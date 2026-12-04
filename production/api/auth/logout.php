<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../db.php';
$token = getBearerToken();
if ($token) {
    $pdo = getDB();
    if ($pdo) {
        $stmt = $pdo->prepare("DELETE FROM sessions WHERE token = ?");
        $stmt->execute([$token]);
    }
}
echo json_encode(['success' => true]);
