<?php
header('Content-Type: application/json');
ini_set('display_errors', 0);
error_reporting(E_ALL);

try {
    require_once __DIR__ . '/../db.php';
    
    $rawInput = file_get_contents('php://input');
    $data = json_decode($rawInput, true);
    if (!is_array($data)) {
        $data = $_POST;
    }
    if (empty($data) && !empty($_REQUEST)) {
        $data = $_REQUEST;
    }

    $name = trim(isset($data['name']) ? $data['name'] : (isset($_POST['name']) ? $_POST['name'] : ''));
    $email = trim(isset($data['email']) ? $data['email'] : (isset($_POST['email']) ? $_POST['email'] : ''));
    $password = isset($data['password']) ? $data['password'] : (isset($_POST['password']) ? $_POST['password'] : '');

    if ($name === '' || $email === '' || $password === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Name, email and password are required']);
        exit();
    }

    $pdo = getDB();
    if (!$pdo) {
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Database connection failed. Please run migrations via /migratesql.php?token=spacix_secure_migrate_2026']);
        exit();
    }

    $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$email]);
    if ($stmt->fetch()) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Email already registered']);
        exit();
    }
    
    $id = 'u_' . uniqid();
    $hash = password_hash($password, PASSWORD_BCRYPT);
    $ins = $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, credits, status) VALUES (?, ?, ?, ?, 'Creator', 1000, 'Active')");
    $ins->execute([$id, $name, $email, $hash]);
    
    $token = bin2hex(random_bytes(16));
    
    $pdo->exec("CREATE TABLE IF NOT EXISTS sessions (
        token VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

    $sIns = $pdo->prepare("INSERT INTO sessions (token, user_id) VALUES (?, ?)");
    $sIns->execute([$token, $id]);
    
    echo json_encode([
        'success' => true,
        'token' => $token,
        'user' => [
            'id' => $id,
            'name' => $name,
            'email' => $email,
            'role' => 'Creator',
            'credits' => 1000
        ]
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Registration server exception: ' . $e->getMessage()]);
}
