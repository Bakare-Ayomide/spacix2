<?php
require_once __DIR__ . '/../db.php';

try {
    $data = readJsonBody();
    $name = trim((string)($data['name'] ?? ''));
    $email = strtolower(trim((string)($data['email'] ?? '')));
    $password = (string)($data['password'] ?? '');

    if ($name === '' || $email === '' || $password === '') {
        sendJson(['success' => false, 'error' => 'Name, email and password are required'], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendJson(['success' => false, 'error' => 'Please enter a valid email address'], 400);
    }
    if (strlen($password) < 6) {
        sendJson(['success' => false, 'error' => 'Password must be at least 6 characters'], 400);
    }

    $pdo = getDB();
    if (!$pdo) {
        sendJson(['success' => false, 'error' => 'Database connection unavailable'], 503);
    }

    $stmt = $pdo->prepare("SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1");
    $stmt->execute([$email]);
    if ($stmt->fetch()) {
        sendJson(['success' => false, 'error' => 'Email already registered'], 400);
    }

    $id = makeId('u');
    $hash = password_hash($password, PASSWORD_BCRYPT);
    $cfCountry = !empty($_SERVER['HTTP_CF_IPCOUNTRY']) ? strtoupper(substr(trim((string)$_SERVER['HTTP_CF_IPCOUNTRY']), 0, 10)) : null;

    try {
        $ins = $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, credits, status, country_code, last_active_at) VALUES (?, ?, ?, ?, 'Creator', 1000, 'Active', ?, NOW())");
        $ins->execute([$id, $name, $email, $hash, $cfCountry]);
    } catch (Throwable $e) {
        $ins = $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, credits, status) VALUES (?, ?, ?, ?, 'Creator', 1000, 'Active')");
        $ins->execute([$id, $name, $email, $hash]);
    }

    $token = bin2hex(random_bytes(24));
    $pdo->prepare("INSERT INTO sessions (token, user_id) VALUES (?, ?)")->execute([$token, $id]);
    claimGuestData($pdo, $id, getGuestIdFromRequest($data));

    sendJson([
        'success' => true,
        'token' => $token,
        'user' => [
            'id' => $id,
            'name' => $name,
            'email' => $email,
            'role' => 'Creator',
            'credits' => 1000,
            'status' => 'Active'
        ]
    ]);
} catch (Throwable $e) {
    sendJson(['success' => false, 'error' => 'Registration error: ' . $e->getMessage()], 500);
}
