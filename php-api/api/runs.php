<?php
require_once __DIR__ . '/db.php';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = getDB();
if (!$pdo) sendJson(['error' => 'Database unavailable'], 503);

$authUser = getAuthenticatedUser($pdo);

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT * FROM runs ORDER BY created_at DESC LIMIT 100");
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['metadata'] = $r['metadata'] ? json_decode($r['metadata'], true) : null;
    }
    sendJson($rows);
} elseif ($method === 'POST') {
    $data = readJsonBody();
    $id = !empty($data['id']) ? (string)$data['id'] : makeId('run');
    $userId = $authUser['id'] ?? ($data['user_id'] ?? null);
    $type = (string)($data['type'] ?? 'image');
    $model = (string)($data['model'] ?? 'gemini-2.5-flash');
    $prompt = (string)($data['prompt'] ?? '');
    $resultUrl = (string)($data['result_url'] ?? 'https://spacix.ticketplaster.com/brand/logo.png');
    $status = (string)($data['status'] ?? 'Completed');
    $cost = (int)($data['cost'] ?? 5);
    $metadata = isset($data['metadata']) ? json_encode($data['metadata']) : null;

    $stmt = $pdo->prepare("REPLACE INTO runs (id, user_id, type, model, prompt, result_url, status, cost, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    $stmt->execute([$id, $userId, $type, $model, $prompt, $resultUrl, $status, $cost, $metadata]);
    sendJson(['success' => true, 'id' => $id]);
} elseif ($method === 'DELETE') {
    $path = $_GET['path'] ?? '';
    $parts = explode('/', trim((string)$path, '/'));
    $id = end($parts) ?: ($_GET['id'] ?? '');
    if ($id) {
        $pdo->prepare("DELETE FROM runs WHERE id = ?")->execute([$id]);
    }
    sendJson(['success' => true]);
}
sendJson(['error' => 'Method not allowed'], 405);
