<?php
require_once __DIR__ . '/../db.php';

$token = getBearerToken();
if ($token) {
    $pdo = getDB();
    if ($pdo) {
        try {
            $pdo->prepare("DELETE FROM sessions WHERE token = ?")->execute([$token]);
        } catch (Throwable $e) {}
    }
}
sendJson(['success' => true]);
