<?php
header('Content-Type: application/json');
require_once __DIR__ . '/db.php';
$method = $_SERVER['REQUEST_METHOD'];
$pdo = getDB();

if ($method === 'GET') {
    if (!$pdo) { echo json_encode([]); exit(); }
    $stmt = $pdo->query("SELECT * FROM projects ORDER BY created_at DESC");
    echo json_encode($stmt->fetchAll());
} elseif ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $id = $data['id'] ?? ('proj_' . uniqid());
    $title = $data['title'] ?? 'Untitled Project';
    $description = $data['description'] ?? '';
    
    if (!$pdo) { echo json_encode(['success' => true, 'id' => $id]); exit(); }
    
    $stmt = $pdo->prepare("REPLACE INTO projects (id, title, description) VALUES (?, ?, ?)");
    $stmt->execute([$id, $title, $description]);
    echo json_encode(['success' => true, 'id' => $id]);
}
