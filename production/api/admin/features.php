<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('studio');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $features = $pdo->query("SELECT * FROM feature_settings ORDER BY category ASC, name ASC")->fetchAll();
        foreach ($features as &$f) {
            $f['is_enabled'] = (bool)$f['is_enabled'];
            $f['rate_limit_per_hour'] = (int)$f['rate_limit_per_hour'];
            $f['allowed_roles'] = $f['allowed_roles_json'] ? json_decode($f['allowed_roles_json'], true) : [];
            $f['default_settings'] = $f['default_settings_json'] ? json_decode($f['default_settings_json'], true) : new stdClass();
        }
        $models = $pdo->query("SELECT m.*, p.name AS provider_name FROM ai_provider_models m LEFT JOIN ai_providers p ON m.provider_id = p.id ORDER BY m.category ASC, m.display_name ASC")->fetchAll();
        sendJson(['features' => $features, 'models' => $models]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PUT' || $method === 'PATCH') {
        $id = trim((string)($data['id'] ?? '')) ?: makeId('feat');
        $featureKey = trim((string)($data['feature_key'] ?? ''));
        $name = trim((string)($data['name'] ?? ''));
        if ($featureKey === '' || $name === '') sendJson(['error' => 'feature_key and name required'], 400);

        $pdo->prepare("
            REPLACE INTO feature_settings (id, feature_key, name, category, description, is_enabled, min_plan, allowed_roles_json, default_model, rate_limit_per_hour, default_settings_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ")->execute([
            $id,
            $featureKey,
            $name,
            trim((string)($data['category'] ?? 'studio')),
            $data['description'] ?? null,
            isset($data['is_enabled']) ? (!empty($data['is_enabled']) ? 1 : 0) : 1,
            trim((string)($data['min_plan'] ?? 'free')),
            json_encode($data['allowed_roles'] ?? ['Creator', 'Admin', 'Super Admin']),
            $data['default_model'] ?? null,
            max(1, (int)($data['rate_limit_per_hour'] ?? 60)),
            json_encode($data['default_settings'] ?? new stdClass())
        ]);

        logAdminAction($pdo, $adminUser, 'studio.feature_update', 'feature_setting', $id, ['feature_key' => $featureKey, 'is_enabled' => $data['is_enabled'] ?? true]);
        sendJson(['success' => true, 'id' => $id]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
