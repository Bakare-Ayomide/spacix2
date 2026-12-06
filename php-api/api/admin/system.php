<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('system');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $action = (string)($_GET['action'] ?? '');

        if ($action === 'export_backup') {
            $allowedTables = ['users', 'admin_roles', 'ai_providers', 'ai_provider_models', 'subscription_plans', 'credit_packages', 'feature_settings', 'runs', 'elements', 'projects', 'transactions'];
            $dump = [
                'exported_at' => date('c'),
                'database' => 'aixdqvdz_spacix',
                'exported_by' => $adminUser['email'],
                'tables' => []
            ];
            foreach ($allowedTables as $tbl) {
                try {
                    $rows = $pdo->query("SELECT * FROM `$tbl` LIMIT 2000")->fetchAll();
                    if ($tbl === 'users') {
                        foreach ($rows as &$r) unset($r['password_hash']);
                    }
                    if ($tbl === 'ai_providers') {
                        foreach ($rows as &$r) unset($r['api_key_enc']);
                    }
                    $dump['tables'][$tbl] = $rows;
                } catch (Throwable $e) {
                    $dump['tables'][$tbl] = [];
                }
            }
            logAdminAction($pdo, $adminUser, 'system.export_backup', 'database', 'aixdqvdz_spacix');
            sendJson($dump);
        }

        $mysqlVersion = $pdo->query("SELECT VERSION()")->fetchColumn();
        $tables = $pdo->query("
            SELECT table_name, table_rows,
                   ROUND((data_length + index_length) / 1024 / 1024, 3) AS size_mb,
                   update_time
            FROM information_schema.tables
            WHERE table_schema = DATABASE()
            ORDER BY (data_length + index_length) DESC
        ")->fetchAll();

        $migrations = [];
        try {
            $migrations = $pdo->query("SELECT * FROM schema_migrations ORDER BY id ASC")->fetchAll();
        } catch (Throwable $e) {}

        $settingsRows = $pdo->query("SELECT config_key, config_value FROM settings WHERE config_key NOT IN ('app_enc_key', 'smtp_password', 'runware_api_key')")->fetchAll();
        $settingsMap = [];
        foreach ($settingsRows as $r) $settingsMap[$r['config_key']] = $r['config_value'];

        $recentErrors = $pdo->query("
            SELECT id, type, model, error_message, created_at FROM runs WHERE LOWER(status) IN ('failed', 'error') ORDER BY created_at DESC LIMIT 20
        ")->fetchAll();

        $providerErrors = $pdo->query("
            SELECT id, provider_id, status_code, latency_ms, error_message, created_at FROM provider_usage_logs WHERE is_error = 1 ORDER BY created_at DESC LIMIT 20
        ")->fetchAll();

        sendJson([
            'php_version' => PHP_VERSION,
            'mysql_version' => $mysqlVersion,
            'db_host' => '102.203.116.13',
            'tables' => $tables,
            'migrations' => $migrations,
            'settings' => $settingsMap,
            'recent_errors' => $recentErrors,
            'provider_errors' => $providerErrors,
        ]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PUT') {
        $allowedKeys = ['maintenance_mode', 'maintenance_message', 'max_upload_mb', 'default_signup_credits', 'allow_registrations', 'storage_provider', 'cdn_base_url'];
        foreach ($allowedKeys as $k) {
            if (array_key_exists($k, $data)) {
                $pdo->prepare("REPLACE INTO settings (config_key, config_value) VALUES (?, ?)")->execute([$k, (string)$data[$k]]);
            }
        }
        logAdminAction($pdo, $adminUser, 'system.settings_update', 'settings', 'global', $data);
        sendJson(['success' => true]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
