<?php
require_once __DIR__ . '/db.php';
$t0 = microtime(true);
$pdo = getDB();
if (!$pdo) {
    sendJson([
        'status' => 'error',
        'mysql' => 'disconnected',
        'error' => 'Unable to connect to MySQL server',
        'time' => date('c')
    ], 503);
}
try {
    $pdo->query('SELECT 1');
    $latencyMs = (int)round((microtime(true) - $t0) * 1000);
    $uCount = (int)($pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() ?: 0);
    sendJson([
        'status' => 'ok',
        'mysql' => 'connected',
        'latency_ms' => $latencyMs,
        'users_count' => $uCount,
        'time' => date('c')
    ]);
} catch (Throwable $e) {
    sendJson([
        'status' => 'error',
        'mysql' => 'error',
        'error' => $e->getMessage(),
        'time' => date('c')
    ], 500);
}
