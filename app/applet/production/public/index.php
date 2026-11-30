<?php
/**
 * SPACIX PHP Production API Router & Entry Point
 */
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once __DIR__ . '/../app/Database.php';
require_once __DIR__ . '/../app/Auth.php';
require_once __DIR__ . '/../app/ProviderService.php';
require_once __DIR__ . '/../app/HistoryService.php';

$endpoint = $_GET['endpoint'] ?? '';
$segments = explode('/', trim($endpoint, '/'));

$method = $_SERVER['REQUEST_METHOD'];
$user = Auth::resolveUser();

// Helper JSON response
function jsonResponse($data, int $status = 200) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data);
    exit;
}

// Router
try {
    if ($segments[0] === 'api') {
        array_shift($segments);
    }

    $resource = $segments[0] ?? '';
    $action = $segments[1] ?? '';

    // Bootstrap
    if ($resource === 'bootstrap' && $method === 'GET') {
        $adminCount = Database::fetchOne("SELECT COUNT(*) as cnt FROM users WHERE is_admin = 1")['cnt'] ?? 0;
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
        // Load local registry or database app configs
        jsonResponse([
            'apps' => [],
            'drafts' => false,
            'hosted' => true,
        ]);
    }

    // History Feed
    if ($resource === 'history' && $method === 'GET') {
        $entries = HistoryService::listGenerations($user ? $user['id'] : null);
        jsonResponse(['entries' => $entries]);
    }

    // Fallback API 404
    jsonResponse(['error' => 'API endpoint not found: ' . $endpoint], 404);

} catch (Exception $e) {
    jsonResponse(['error' => $e->getMessage()], 500);
}
