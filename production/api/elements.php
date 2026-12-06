<?php
require_once __DIR__ . '/db.php';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = getDB();
if (!$pdo) sendJson(['error' => 'Database unavailable'], 503);

$authUser = getAuthenticatedUser($pdo);

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT * FROM elements ORDER BY created_at DESC LIMIT 200");
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) {
        $r['data'] = $r['data'] ? json_decode($r['data'], true) : null;
    }
    sendJson($rows);
} elseif ($method === 'POST') {
    $data = readJsonBody();
    $id = !empty($data['id']) ? (string)$data['id'] : makeId('elem');
    $userId = $authUser['id'] ?? ($data['user_id'] ?? null);
    $category = (string)($data['category'] ?? 'general');
    $title = (string)($data['title'] ?? 'Untitled');
    $elementData = isset($data['data']) ? json_encode($data['data']) : null;
    $stmt = $pdo->prepare("REPLACE INTO elements (id, user_id, category, title, data) VALUES (?, ?, ?, ?, ?)");
    $stmt->execute([$id, $userId, $category, $title, $elementData]);
    sendJson(['success' => true, 'id' => $id]);
} elseif ($method === 'DELETE') {
    $path = $_GET['path'] ?? '';
    $parts = explode('/', trim((string)$path, '/'));
    $id = end($parts) ?: ($_GET['id'] ?? '');
    if ($id) {
        $pdo->prepare("DELETE FROM elements WHERE id = ?")->execute([$id]);
    }
    sendJson(['success' => true]);
}
sendJson(['error' => 'Method not allowed'], 405);
