<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('overview');
$pdo = $auth['pdo'];

try {
    $uCount = (int)($pdo->query("SELECT COUNT(*) FROM users")->fetchColumn() ?: 0);
    $rCount = (int)($pdo->query("SELECT COUNT(*) FROM runs")->fetchColumn() ?: 0);
    $revCents = (int)($pdo->query("SELECT COALESCE(SUM(amount_cents), 0) FROM transactions WHERE LOWER(status) = 'completed' AND tx_type != 'refund'")->fetchColumn() ?: 0);

    sendJson([
        'users' => $uCount,
        'generations' => $rCount,
        'revenue' => '$' . number_format($revCents / 100, 2),
        'dbStatus' => 'Connected (MySQL)'
    ]);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
