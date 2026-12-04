<?php
require_once __DIR__ . '/db.php';
header('Content-Type: application/json');
$pdo = getDB();
if ($pdo) {
    try {
        $stmt = $pdo->query("SELECT 1 as connected");
        $row = $stmt->fetch();
        echo json_encode(['status' => 'ok', 'mysql' => 'connected', 'host' => '102.203.116.13', 'time' => date('c')]);
    } catch (Exception $e) {
        echo json_encode(['status' => 'error', 'mysql' => 'disconnected', 'error' => $e->getMessage()]);
    }
} else {
    echo json_encode(['status' => 'ok', 'mysql' => 'local_fallback', 'time' => date('c')]);
}
