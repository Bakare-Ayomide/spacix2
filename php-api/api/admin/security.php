<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('security');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $roles = $pdo->query("SELECT * FROM admin_roles ORDER BY is_system DESC, name ASC")->fetchAll();
        foreach ($roles as &$r) {
            $r['is_system'] = (bool)$r['is_system'];
            $r['permissions'] = json_decode($r['permissions_json'], true) ?: [];
        }

        $admins = $pdo->query("
            SELECT id, name, email, role, status, last_active_at, created_at
            FROM users
            WHERE role IN (SELECT name FROM admin_roles) OR role IN ('Super Admin', 'Admin', 'Moderator', 'Finance Manager', 'Support Agent')
            ORDER BY created_at ASC
        ")->fetchAll();

        $auditLogs = $pdo->query("
            SELECT * FROM admin_activity_logs ORDER BY created_at DESC LIMIT 100
        ")->fetchAll();

        $sessions = $pdo->query("
            SELECT s.token, s.user_id, s.ip_address, s.user_agent, s.last_seen_at, s.created_at, u.name AS user_name, u.email AS user_email, u.role
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            ORDER BY COALESCE(s.last_seen_at, s.created_at) DESC
            LIMIT 60
        ")->fetchAll();
        foreach ($sessions as &$sess) {
            $sess['is_current'] = ($sess['token'] === ($adminUser['session_token'] ?? ''));
            $sess['token_preview'] = substr($sess['token'], 0, 8) . '••••';
            $sess['token_id'] = hash('sha256', $sess['token']);
            unset($sess['token']);
        }

        sendJson([
            'roles' => $roles,
            'admins' => $admins,
            'audit_logs' => $auditLogs,
            'sessions' => $sessions,
        ]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PUT') {
        $action = (string)($data['action'] ?? '');

        if ($action === 'save_role') {
            $id = trim((string)($data['id'] ?? '')) ?: makeId('role');
            $name = trim((string)($data['name'] ?? ''));
            $desc = trim((string)($data['description'] ?? ''));
            $perms = is_array($data['permissions'] ?? null) ? $data['permissions'] : [];
            if ($name === '') sendJson(['error' => 'Role name required'], 400);

            $pdo->prepare("REPLACE INTO admin_roles (id, name, description, permissions_json, is_system) VALUES (?, ?, ?, ?, COALESCE((SELECT is_system FROM (SELECT is_system FROM admin_roles WHERE id = ?) t), 0))")
                ->execute([$id, $name, $desc, json_encode($perms), $id]);
            logAdminAction($pdo, $adminUser, 'security.role_save', 'admin_role', $id, ['name' => $name, 'permissions' => $perms]);
            sendJson(['success' => true, 'id' => $id]);
        }

        if ($action === 'revoke_session') {
            $tokenId = trim((string)($data['token_id'] ?? ''));
            if ($tokenId === '') sendJson(['error' => 'token_id required'], 400);
            if ($tokenId === hash('sha256', (string)($adminUser['session_token'] ?? ''))) {
                sendJson(['error' => 'Cannot revoke your currently active session from this panel'], 400);
            }
            $pdo->prepare("DELETE FROM sessions WHERE SHA2(token, 256) = ?")->execute([$tokenId]);
            logAdminAction($pdo, $adminUser, 'security.revoke_session', 'session', $tokenId);
            sendJson(['success' => true]);
        }

        sendJson(['error' => 'Unknown security action'], 400);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
