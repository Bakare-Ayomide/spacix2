<?php
require_once __DIR__ . '/../db.php';

try {
    $token = getBearerToken();
    if (!$token) {
        sendJson(['error' => 'No token provided'], 401);
    }

    $pdo = getDB();
    if (!$pdo) {
        sendJson(['error' => 'Database unavailable'], 503);
    }

    $user = getAuthenticatedUser($pdo);
    if (!$user) {
        sendJson(['error' => 'Invalid session'], 401);
    }

    $user['credits'] = (int)$user['credits'];
    $user['permissions'] = getRolePermissions($pdo, (string)$user['role']);
    unset($user['session_token']);
    sendJson($user);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
