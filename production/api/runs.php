<?php
header('Content-Type: application/json');
require_once __DIR__ . '/db.php';
$method = $_SERVER['REQUEST_METHOD'];
$pdo = getDB();

if ($method === 'GET') {
    if (!$pdo) { echo json_encode([]); exit(); }
    $stmt = $pdo->query("SELECT * FROM runs ORDER BY created_at DESC LIMIT 100");
    $rows = $stmt->fetchAll();
    $result = array_map(function($r) {
        $r['metadata'] = $r['metadata'] ? json_decode($r['metadata']) : null;
        return $r;
    }, $rows);
    echo json_encode($result);
} elseif ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $id = $data['id'] ?? ('run_' . uniqid());
    $type = $data['type'] ?? 'image';
    $model = $data['model'] ?? 'gemini-2.5-flash';
    $prompt = $data['prompt'] ?? '';
    $resultUrl = $data['result_url'] ?? 'https://spacix.ticketplaster.com/brand/logo.png';
    $status = $data['status'] ?? 'Completed';
    $cost = $data['cost'] ?? 5;
    $metadata = isset($data['metadata']) ? json_encode($data['metadata']) : null;
    
    if (!$pdo) { echo json_encode(['success' => true, 'id' => $id]); exit(); }
    
    $stmt = $pdo->prepare("REPLACE INTO runs (id, type, model, prompt, result_url, status, cost, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    $stmt->execute([$id, $type, $model, $prompt, $resultUrl, $status, $cost, $metadata]);
    echo json_encode(['success' => true, 'id' => $id]);
} elseif ($method === 'DELETE') {
    $path = $_GET['path'] ?? '';
    $parts = explode('/', trim($path, '/'));
    $id = end($parts);
    if ($id && $pdo) {
        $stmt = $pdo->prepare("DELETE FROM runs WHERE id = ?");
        $stmt->execute([$id]);
    }
    echo json_encode(['success' => true]);
}
