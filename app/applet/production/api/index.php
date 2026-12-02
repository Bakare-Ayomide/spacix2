<?php
/**
 * SPACIX Dedicated API Router (Physical file at /api/index.php for cPanel compatibility)
 */
error_reporting(E_ALL);
ini_set('display_errors', '0');

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function jsonResponse($data, int $status = 200) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data);
    exit;
}

try {
    require_once __DIR__ . '/../app/Database.php';
    require_once __DIR__ . '/../app/Auth.php';
    require_once __DIR__ . '/../app/ProviderService.php';
    require_once __DIR__ . '/../app/HistoryService.php';

    // Parse request URI or endpoint query param
    $uri = $_SERVER['REQUEST_URI'] ?? '';
    $path = parse_url($uri, PHP_URL_PATH) ?? '';
    $endpoint = $_GET['endpoint'] ?? '';

    if (empty($endpoint)) {
        // Extract everything after /api/
        if (preg_match('#/api/(.+)#', $path, $m)) {
            $endpoint = $m[1];
        } else {
            $endpoint = trim(str_replace('/api', '', $path), '/');
        }
    }

    $endpoint = trim(parse_url($endpoint, PHP_URL_PATH), '/');
    $segments = explode('/', $endpoint);
    $method = $_SERVER['REQUEST_METHOD'];

    $user = null;
    try {
        $user = Auth::resolveUser();
    } catch (Exception $ex) {}

    $resource = $segments[0] ?? '';
    $action = $segments[1] ?? '';

    // Bootstrap
    if ($resource === 'bootstrap' && $method === 'GET') {
        $adminCount = 1;
        try {
            $row = Database::fetchOne("SELECT COUNT(*) as cnt FROM users WHERE is_admin = 1");
            $adminCount = $row['cnt'] ?? 0;
        } catch (Exception $dbEx) {}

        jsonResponse([
            'platform_name' => 'SPACIX',
            'platform_tagline' => 'Cloud AI Creative Studio',
            'logo_url' => 'https://spacix.ticketplaster.com/brand/logo.png',
            'registration_enabled' => true,
            'require_email_verification' => false,
            'guest_browsing_enabled' => true,
            'credit_billing_enabled' => true,
            'maintenance_mode' => false,
            'needs_admin_bootstrap' => $adminCount == 0,
            'user' => $user ? [
                'id' => $user['id'],
                'email' => $user['email'],
                'display_name' => $user['display_name'],
                'is_admin' => (bool)$user['is_admin'],
                'roles' => $user['roles'] ?? [],
            ] : null,
        ]);
    }

    // Auth Login
    if ($resource === 'auth' && $action === 'login' && $method === 'POST') {
        $body = json_decode(file_get_contents('php://input'), true);
        $email = strtolower(trim($body['email'] ?? ''));
        $password = $body['password'] ?? '';

        $dbUser = Database::fetchOne("SELECT * FROM users WHERE email = ? LIMIT 1", [$email]);
        if (!$dbUser || !Auth::verifyPassword($password, $dbUser['password_hash'])) {
            jsonResponse(['error' => 'Invalid email or password'], 401);
        }

        $token = Auth::generateToken();
        $tokenHash = Auth::hashToken($token);
        $expiresAt = date('Y-m-d H:i:s', time() + 86400 * 7);

        Database::execute(
            "INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
            ['sess_' . uniqid(), $dbUser['id'], $tokenHash, $expiresAt]
        );

        setcookie(Auth::SESSION_COOKIE_NAME, $token, time() + 86400 * 7, '/', '', false, true);

        jsonResponse([
            'user' => [
                'id' => $dbUser['id'],
                'email' => $dbUser['email'],
                'display_name' => $dbUser['display_name'],
                'is_admin' => (bool)$dbUser['is_admin'],
            ],
            'token' => $token,
            'ttl_seconds' => 604800,
        ]);
    }

    // Apps List
    if ($resource === 'apps' && $method === 'GET') {
        jsonResponse([
            'apps' => [],
            'drafts' => false,
            'hosted' => true,
        ]);
    }

    // History Feed
    if ($resource === 'history' && $method === 'GET') {
        $entries = [];
        try {
            $entries = HistoryService::listGenerations($user ? $user['id'] : null);
        } catch (Exception $ex) {}
        jsonResponse(['entries' => $entries]);
    }

    jsonResponse(['error' => 'API endpoint not found: ' . $endpoint], 404);

} catch (Exception $e) {
    jsonResponse(['error' => $e->getMessage()], 500);
}
