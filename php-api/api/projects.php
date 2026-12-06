<?php
require_once __DIR__ . '/db.php';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = getDB();
if (!$pdo) sendJson(['error' => 'Database unavailable'], 503);

$authUser = getAuthenticatedUser($pdo);

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT * FROM projects ORDER BY created_at DESC LIMIT 200");
    sendJson($stmt->fetchAll());
} elseif ($method === 'POST') {
    $data = readJsonBody();
    $id = !empty($data['id']) ? (string)$data['id'] : makeId('proj');
    $userId = $authUser['id'] ?? ($data['user_id'] ?? null);
    $title = (string)($data['title'] ?? 'Untitled Project');
    $description = (string)($data['description'] ?? '');
    $stmt = $pdo->prepare("REPLACE INTO projects (id, user_id, title, description) VALUES (?, ?, ?, ?)");
    $stmt->execute([$id, $userId, $title, $description]);
    sendJson(['success' => true, 'id' => $id]);
}
sendJson(['error' => 'Method not allowed'], 405);
