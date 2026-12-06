<?php
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'POST';
if ($method !== 'POST') {
    sendJson(['success' => false, 'error' => 'Method not allowed'], 405);
}

$pdo = getDB();
$authUser = $pdo ? getAuthenticatedUser($pdo) : null;

$contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
$isMultipart = strpos($contentType, 'multipart/form-data') !== false || !empty($_FILES['file']);

$body = $isMultipart ? $_POST : readJsonBody();
$actorId = getActorScope($authUser, is_array($body) ? $body : []);
if (!$actorId) {
    $actorId = 'shared';
}

$safeFolder = preg_replace('/[^a-zA-Z0-9_-]/', '', $actorId);
if ($safeFolder === '') $safeFolder = 'shared';

const MAX_UPLOAD_BYTES = 41943040; // 40 MB

$mimeToExt = [
    'image/png' => 'png',
    'image/jpeg' => 'jpg',
    'image/jpg' => 'jpg',
    'image/webp' => 'webp',
    'image/gif' => 'gif',
    'video/mp4' => 'mp4',
    'video/webm' => 'webm',
    'video/quicktime' => 'mov',
    'audio/mpeg' => 'mp3',
    'audio/mp3' => 'mp3',
    'audio/wav' => 'wav',
    'audio/x-wav' => 'wav',
    'audio/wave' => 'wav',
    'audio/ogg' => 'ogg',
    'audio/mp4' => 'm4a',
    'audio/x-m4a' => 'm4a',
    'audio/aac' => 'aac',
];

$allowedExts = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov', 'mp3', 'wav', 'ogg', 'm4a', 'aac'];

$rawBytes = null;
$origName = 'upload';
$declaredMime = '';
$tmpFilePath = null;

try {
    if ($isMultipart && !empty($_FILES['file'])) {
        $f = $_FILES['file'];
        if (!empty($f['error']) && (int)$f['error'] !== UPLOAD_ERR_OK) {
            sendJson(['success' => false, 'error' => 'File upload error code: ' . (int)$f['error']], 400);
        }
        $size = (int)($f['size'] ?? 0);
        if ($size <= 0 || $size > MAX_UPLOAD_BYTES) {
            sendJson(['success' => false, 'error' => 'File must be between 1 byte and 40 MB'], 400);
        }
        $tmpFilePath = (string)$f['tmp_name'];
        $origName = (string)($f['name'] ?? 'upload');
        $declaredMime = strtolower((string)($f['type'] ?? ''));
    } else {
        $dataUrl = (string)($body['data_url'] ?? ($body['base64'] ?? ''));
        $origName = (string)($body['filename'] ?? 'upload');
        $declaredMime = strtolower((string)($body['mime_type'] ?? ''));
        if ($dataUrl === '') {
            sendJson(['success' => false, 'error' => 'No file or data_url provided'], 400);
        }
        if (preg_match('/^data:([^;]+);base64,(.+)$/s', $dataUrl, $m)) {
            $declaredMime = strtolower(trim($m[1]));
            $rawBytes = base64_decode($m[2], true);
        } else {
            $rawBytes = base64_decode($dataUrl, true);
        }
        if ($rawBytes === false || $rawBytes === '') {
            sendJson(['success' => false, 'error' => 'Invalid base64 payload'], 400);
        }
        if (strlen($rawBytes) > MAX_UPLOAD_BYTES) {
            sendJson(['success' => false, 'error' => 'File exceeds 40 MB limit'], 400);
        }
    }

    // Detect MIME from actual file magic bytes
    $detectedMime = '';
    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($finfo) {
            $detectedMime = $tmpFilePath
                ? strtolower((string)finfo_file($finfo, $tmpFilePath))
                : strtolower((string)finfo_buffer($finfo, $rawBytes));
            finfo_close($finfo);
        }
    }

    $extFromName = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    $effectiveMime = isset($mimeToExt[$detectedMime]) ? $detectedMime : (isset($mimeToExt[$declaredMime]) ? $declaredMime : '');

    if ($effectiveMime === '' || !isset($mimeToExt[$effectiveMime])) {
        sendJson(['success' => false, 'error' => 'Unsupported or unsafe file type: ' . ($detectedMime ?: $declaredMime ?: 'unknown')], 415);
    }

    $ext = $mimeToExt[$effectiveMime];
    if ($extFromName !== '' && in_array($extFromName, $allowedExts, true)) {
        // Keep jpg/jpeg or matching category extension
        if (strpos($effectiveMime, 'image/') === 0 && in_array($extFromName, ['png', 'jpg', 'jpeg', 'webp', 'gif'], true)) {
            $ext = $extFromName === 'jpeg' ? 'jpg' : $extFromName;
        }
    }

    $uploadsRoot = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads';
    if (!is_dir($uploadsRoot)) {
        if (!@mkdir($uploadsRoot, 0755, true) && !is_dir($uploadsRoot)) {
            sendJson(['success' => false, 'error' => 'Failed to create uploads directory'], 500);
        }
    }

    // Disable script execution inside uploads directory
    $htaccessPath = $uploadsRoot . DIRECTORY_SEPARATOR . '.htaccess';
    if (!file_exists($htaccessPath)) {
        @file_put_contents($htaccessPath, "Options -ExecCGI -Indexes\n<FilesMatch \"\\.(php|phtml|php3|php4|php5|php7|phps|cgi|pl|py|jsp|asp|sh|svg|html|htm)$\">\n    <IfModule mod_authz_core.c>\n        Require all denied\n    </IfModule>\n    <IfModule !mod_authz_core.c>\n        Order allow,deny\n        Deny from all\n    </IfModule>\n</FilesMatch>\n");
    }

    $subMonth = date('Ym');
    $targetDir = $uploadsRoot . DIRECTORY_SEPARATOR . $safeFolder . DIRECTORY_SEPARATOR . $subMonth;
    if (!is_dir($targetDir)) {
        if (!@mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
            sendJson(['success' => false, 'error' => 'Failed to create user upload subfolder'], 500);
        }
    }

    $realBase = realpath($uploadsRoot);
    $realTargetDir = realpath($targetDir);
    if ($realBase === false || $realTargetDir === false || strpos($realTargetDir, $realBase) !== 0) {
        sendJson(['success' => false, 'error' => 'Invalid upload target path'], 400);
    }

    $finalFilename = makeId('upl') . '.' . $ext;
    $destPath = $realTargetDir . DIRECTORY_SEPARATOR . $finalFilename;

    if ($tmpFilePath !== null) {
        if (is_uploaded_file($tmpFilePath)) {
            if (!@move_uploaded_file($tmpFilePath, $destPath)) {
                sendJson(['success' => false, 'error' => 'Failed to move uploaded file'], 500);
            }
        } elseif (!@copy($tmpFilePath, $destPath)) {
            sendJson(['success' => false, 'error' => 'Failed to store uploaded file'], 500);
        }
    } else {
        if (@file_put_contents($destPath, $rawBytes) === false) {
            sendJson(['success' => false, 'error' => 'Failed to write uploaded file'], 500);
        }
    }

    $finalSize = @filesize($destPath) ?: ($rawBytes !== null ? strlen($rawBytes) : 0);
    $relUrlPath = '/uploads/' . $safeFolder . '/' . $subMonth . '/' . $finalFilename;
    $publicUrl = getPublicOriginUrl() . $relUrlPath;

    sendJson([
        'success' => true,
        'storage_type' => 'ftp',
        'url' => $publicUrl,
        'path' => $relUrlPath,
        'filename' => $origName,
        'stored_filename' => $finalFilename,
        'mime_type' => $effectiveMime,
        'file_size' => (int)$finalSize,
    ]);
} catch (Throwable $e) {
    sendJson(['success' => false, 'error' => 'Upload error: ' . $e->getMessage()], 500);
}
