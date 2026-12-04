<?php
header('Content-Type: application/json');
require_once __DIR__ . '/db.php';
$method = $_SERVER['REQUEST_METHOD'];
$pdo = getDB();

if ($method === 'GET') {
    if (!$pdo) { echo json_encode([]); exit(); }
    $stmt = $pdo->query("SELECT * FROM elements ORDER BY created_at DESC");
    $rows = $stmt->fetchAll();
    $result = array_map(function($r) {
        $r['data'] = $r['data'] ? json_decode($r['data']) : null;
        return $r;
    }, $rows);
    echo json_encode($result);
} elseif ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $id = $data['id'] ?? ('elem_' . uniqid());
    $category = $data['category'] ?? 'general';
    $title = $data['title'] ?? 'Untitled';
    $elementData = isset($data['data']) ? json_encode($data['data']) : null;
    
    if (!$pdo) { echo json_encode(['success' => true, 'id' => $id]); exit(); }
    
    $stmt = $pdo->prepare("REPLACE INTO elements (id, category, title, data) VALUES (?, ?, ?, ?)");
    $stmt->execute([$id, $category, $title, $elementData]);
    echo json_encode(['success' => true, 'id' => $id]);
} elseif ($method === 'DELETE') {
    $path = $_GET['path'] ?? '';
    $parts = explode('/', trim($path, '/'));
    $id = end($parts);
    if ($id && $pdo) {
        $stmt = $pdo->prepare("DELETE FROM elements WHERE id = ?");
        $stmt->execute([$id]);
    }
    echo json_encode(['success' => true]);
}
