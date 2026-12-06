<?php
header('Content-Type: application/json; charset=utf-8');
$secretToken = 'spacix_secure_migrate_2026';
$providedToken = $_GET['token'] ?? '';

if ($providedToken !== $secretToken) {
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Unauthorized extraction token']);
    exit();
}

function rrmdirSafe($dir) {
    if (!is_dir($dir)) return;
    $items = scandir($dir);
    foreach ($items as $item) {
        if ($item === '.' || $item === '..') continue;
        $full = $dir . DIRECTORY_SEPARATOR . $item;
        if (is_dir($full)) {
            rrmdirSafe($full);
        } else {
            @unlink($full);
        }
    }
    @rmdir($dir);
}

$tarFile = __DIR__ . '/deploy.tar.gz';
if (!file_exists($tarFile)) {
    echo json_encode(['success' => false, 'error' => 'deploy.tar.gz not found']);
    exit();
}

try {
    $phar = new PharData($tarFile);
    $phar->extractTo(__DIR__, null, true);

    // Clean up any stale nested /api/api folder from earlier FTP path mismatch
    if (is_dir(__DIR__ . '/api/api')) {
        rrmdirSafe(__DIR__ . '/api/api');
    }

    @unlink($tarFile);
    @unlink(__DIR__ . '/extract.php');
    echo json_encode(['success' => true, 'message' => 'Successfully extracted deploy.tar.gz and updated all production assets!']);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
