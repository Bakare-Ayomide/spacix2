<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../db.php';
requireAdmin();
$pdo = getDB();
if (!$pdo) { echo json_encode([]); exit(); }
$stmt = $pdo->query("SELECT id, name, email, role, credits, status, created_at FROM users ORDER BY created_at DESC");
echo json_encode($stmt->fetchAll());
