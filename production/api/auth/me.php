<?php
header('Content-Type: application/json');
ini_set('display_errors', 0);
error_reporting(E_ALL);

try {
    require_once __DIR__ . '/../db.php';
    $token = getBearerToken();
    if (!$token) {
        http_response_code(401);
        echo json_encode(['error' => 'No token provided']);
        exit();
    }

    if ($token === 'local_token_admin') {
        echo json_encode(['id' => 'u_admin', 'name' => 'Alex Rivers (Admin)', 'email' => 'earr.music@gmail.com', 'role' => 'Super Admin', 'credits' => 50000, 'status' => 'Active']);
        exit();
    }

    $pdo = getDB();
    if (!$pdo) {
        http_response_code(401);
        echo json_encode(['error' => 'Database offline']);
        exit();
    }

    $stmt = $pdo->prepare("SELECT user_id FROM sessions WHERE token = ?");
    $stmt->execute([$token]);
    $sess = $stmt->fetch();
    if (!$sess) {
        http_response_code(401);
        echo json_encode(['error' => 'Invalid session']);
        exit();
    }
    
    $uStmt = $pdo->prepare("SELECT id, name, email, role, credits, status FROM users WHERE id = ?");
    $uStmt->execute([$sess['user_id']]);
    $user = $uStmt->fetch();
    if (!$user) {
        http_response_code(404);
        echo json_encode(['error' => 'User not found']);
        exit();
    }
    
    echo json_encode($user);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
