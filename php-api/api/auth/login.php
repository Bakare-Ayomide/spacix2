<?php
require_once __DIR__ . '/../db.php';

try {
    $data = readJsonBody();
    $email = strtolower(trim((string)($data['email'] ?? '')));
    $password = (string)($data['password'] ?? '');

    if ($email === '' || $password === '') {
        sendJson(['success' => false, 'error' => 'Email and password are required'], 400);
    }

    $pdo = getDB();
    if (!$pdo) {
        sendJson(['success' => false, 'error' => 'Database connection unavailable'], 503);
    }

    $stmt = $pdo->prepare("SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1");
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string)$user['password_hash'])) {
        sendJson(['success' => false, 'error' => 'Invalid email or password'], 401);
    }

    if (strtolower((string)$user['status']) !== 'active') {
        $reason = $user['suspended_reason'] ? (' Reason: ' . $user['suspended_reason']) : '';
        sendJson(['success' => false, 'error' => 'Account is ' . $user['status'] . '.' . $reason], 403);
    }

    $token = bin2hex(random_bytes(24));
    $ip = getClientIp();
    $ua = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 500);
    $cfCountry = !empty($_SERVER['HTTP_CF_IPCOUNTRY']) ? strtoupper(substr(trim((string)$_SERVER['HTTP_CF_IPCOUNTRY']), 0, 10)) : null;

    try {
        $sIns = $pdo->prepare("INSERT INTO sessions (token, user_id, ip_address, user_agent, last_seen_at) VALUES (?, ?, ?, ?, NOW())");
        $sIns->execute([$token, $user['id'], $ip, $ua]);
        $pdo->prepare("UPDATE users SET last_active_at = NOW(), country_code = COALESCE(country_code, ?) WHERE id = ?")
            ->execute([$cfCountry, $user['id']]);
    } catch (Throwable $e) {
        // Fallback if sessions columns haven't migrated yet
        $sIns = $pdo->prepare("INSERT INTO sessions (token, user_id) VALUES (?, ?)");
        $sIns->execute([$token, $user['id']]);
    }

    claimGuestData($pdo, (string)$user['id'], getGuestIdFromRequest($data));

    $perms = getRolePermissions($pdo, (string)$user['role']);

    sendJson([
        'success' => true,
        'token' => $token,
        'user' => [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
            'credits' => (int)$user['credits'],
            'status' => $user['status'],
            'subscription_tier' => $user['subscription_tier'] ?? 'free',
            'permissions' => $perms,
        ]
    ]);
} catch (Throwable $e) {
    sendJson(['success' => false, 'error' => 'Login error: ' . $e->getMessage()], 500);
}
