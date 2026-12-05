<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../db.php';
requireAdmin();
$pdo = getDB();
if (!$pdo) { echo json_encode([]); exit(); }

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'POST' || $method === 'PUT') {
    $data = json_decode(file_get_contents('php://input'), true);
    $userId = $data['id'] ?? '';
    $credits = $data['credits'] ?? null;
    $role = $data['role'] ?? null;
    $status = $data['status'] ?? null;

    if ($userId) {
        $updates = [];
        $params = [];
        if ($credits !== null) { $updates[] = "credits = ?"; $params[] = (int)$credits; }
        if ($role !== null) { $updates[] = "role = ?"; $params[] = $role; }
        if ($status !== null) { $updates[] = "status = ?"; $params[] = $status; }
        if (!empty($updates)) {
            $params[] = $userId;
            $stmt = $pdo->prepare("UPDATE users SET " . implode(', ', $updates) . " WHERE id = ?");
            $stmt->execute($params);
        }
        echo json_encode(['success' => true]);
        exit();
    }
}

$stmt = $pdo->query("SELECT id, name, email, role, credits, status, created_at FROM users ORDER BY created_at DESC LIMIT 200");
echo json_encode($stmt->fetchAll());
