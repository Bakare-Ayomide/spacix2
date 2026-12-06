<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('notifications');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $list = $pdo->query("SELECT * FROM system_notifications ORDER BY created_at DESC LIMIT 80")->fetchAll();
        $emailCfg = [];
        $cfgRows = $pdo->query("SELECT config_key, config_value FROM settings WHERE config_key LIKE 'smtp_%' OR config_key = 'email_from_address'")->fetchAll();
        foreach ($cfgRows as $r) {
            if ($r['config_key'] === 'smtp_password') {
                $emailCfg['smtp_password_masked'] = maskSecret(decryptSecret($pdo, $r['config_value']));
            } else {
                $emailCfg[$r['config_key']] = $r['config_value'];
            }
        }
        sendJson(['notifications' => $list, 'email_config' => $emailCfg]);
    }

    $data = readJsonBody();
    if ($method === 'POST') {
        $action = (string)($data['action'] ?? 'send');

        if ($action === 'save_email_config') {
            $keys = ['smtp_host', 'smtp_port', 'smtp_user', 'email_from_address'];
            foreach ($keys as $k) {
                if (array_key_exists($k, $data)) {
                    $pdo->prepare("REPLACE INTO settings (config_key, config_value) VALUES (?, ?)")->execute([$k, (string)$data[$k]]);
                }
            }
            if (!empty($data['smtp_password'])) {
                $pdo->prepare("REPLACE INTO settings (config_key, config_value) VALUES ('smtp_password', ?)")
                    ->execute([encryptSecret($pdo, (string)$data['smtp_password'])]);
            }
            logAdminAction($pdo, $adminUser, 'notifications.email_config', 'settings', 'smtp');
            sendJson(['success' => true]);
        }

        $title = trim((string)($data['title'] ?? ''));
        $message = trim((string)($data['message'] ?? ''));
        $type = trim((string)($data['type'] ?? 'announcement'));
        $scope = trim((string)($data['target_scope'] ?? 'all'));
        $targetVal = trim((string)($data['target_value'] ?? ''));
        $channel = trim((string)($data['channel'] ?? 'in_app'));
        if ($title === '' || $message === '') sendJson(['error' => 'Title and message required'], 400);

        $recipientCount = 0;
        if ($scope === 'all') {
            $recipientCount = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE LOWER(status) = 'active'")->fetchColumn();
        } elseif ($scope === 'tier' && $targetVal !== '') {
            $s = $pdo->prepare("SELECT COUNT(*) FROM users WHERE subscription_tier = ?");
            $s->execute([$targetVal]);
            $recipientCount = (int)$s->fetchColumn();
        } elseif ($scope === 'user' && $targetVal !== '') {
            $recipientCount = 1;
        }

        $id = makeId('ntf');
        $pdo->prepare("
            INSERT INTO system_notifications (id, title, message, type, target_scope, target_value, channel, delivery_status, recipient_count, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)
        ")->execute([$id, $title, $message, $type, $scope, $targetVal ?: null, $channel, $recipientCount, $adminUser['email']]);

        logAdminAction($pdo, $adminUser, 'notifications.send', 'notification', $id, ['type' => $type, 'scope' => $scope, 'recipients' => $recipientCount]);
        sendJson(['success' => true, 'id' => $id, 'recipient_count' => $recipientCount]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
