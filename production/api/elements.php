<?php
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = getDB();
if (!$pdo) sendJson(['success' => false, 'error' => 'Database unavailable'], 503);

$authUser = getAuthenticatedUser($pdo);
$STAFF_ROLES = ['Super Admin', 'Admin', 'Moderator'];
$isStaff = $authUser && in_array((string)$authUser['role'], $STAFF_ROLES, true);

function formatElementRow(array $r): array {
    $meta = null;
    if (!empty($r['data'])) {
        $decoded = json_decode((string)$r['data'], true);
        if (is_array($decoded)) $meta = $decoded;
    }
    $url = !empty($r['url']) ? (string)$r['url'] : (string)($meta['url'] ?? '');
    $thumb = !empty($r['thumbnail_url']) ? (string)$r['thumbnail_url'] : ((string)($meta['thumbnail'] ?? '') ?: $url);
    return [
        'id' => (string)$r['id'],
        'user_id' => $r['user_id'] ? (string)$r['user_id'] : null,
        'category' => (string)$r['category'],
        'name' => (string)$r['title'],
        'title' => (string)$r['title'],
        'storage_type' => (string)($r['storage_type'] ?? ($meta['storage_type'] ?? 'ftp')),
        'url' => $url,
        'thumbnail' => $thumb,
        'thumbnail_url' => $thumb,
        'media_uuid' => $r['media_uuid'] ?? ($meta['media_uuid'] ?? null),
        'mime_type' => $r['mime_type'] ?? ($meta['mime_type'] ?? null),
        'file_size' => isset($r['file_size']) ? (int)$r['file_size'] : ($meta['file_size'] ?? null),
        'meta' => $meta ?: new stdClass(),
        'data' => $meta ?: new stdClass(),
        'created' => $r['created_at'],
        'created_at' => $r['created_at'],
    ];
}

try {
    if ($method === 'GET') {
        $actorId = getActorScope($authUser);
        $category = trim((string)($_GET['category'] ?? ''));

        $where = [];
        $params = [];

        if ($actorId !== null) {
            $where[] = "user_id = ?";
            $params[] = $actorId;
        } elseif ($isStaff && !empty($_GET['all'])) {
            // Admin full query
        } else {
            sendJson([]);
        }

        if ($category !== '' && $category !== 'all') {
            $where[] = "category = ?";
            $params[] = $category;
        }

        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';
        $stmt = $pdo->prepare("SELECT * FROM elements $whereSql ORDER BY created_at DESC LIMIT 300");
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $out = array_map('formatElementRow', $rows);
        sendJson($out);
    }

    if ($method === 'POST' || $method === 'PUT') {
        $data = readJsonBody();
        $actorId = getActorScope($authUser, $data);
        if (!$actorId) {
            sendJson(['success' => false, 'error' => 'Session or guest identity required'], 401);
        }

        $id = trim((string)($data['id'] ?? ''));
        if ($id === '') $id = makeId('elem');

        $category = trim((string)($data['category'] ?? 'media'));
        $title = trim((string)($data['name'] ?? ($data['title'] ?? 'Untitled Asset')));
        if ($title === '') $title = 'Untitled Asset';
        $title = substr($title, 0, 250);

        $url = trim((string)($data['url'] ?? ($data['data']['url'] ?? '')));
        $thumbnailUrl = trim((string)($data['thumbnail_url'] ?? ($data['thumbnail'] ?? ($data['data']['thumbnail'] ?? $url))));
        $storageType = trim((string)($data['storage_type'] ?? ($data['data']['storage_type'] ?? 'ftp')));
        if (!in_array($storageType, ['ftp', 'runware', 'external'], true)) {
            $storageType = 'ftp';
        }
        $mediaUuid = !empty($data['media_uuid']) ? substr(trim((string)$data['media_uuid']), 0, 120) : null;
        $mimeType = !empty($data['mime_type']) ? substr(trim((string)$data['mime_type']), 0, 120) : null;
        $fileSize = isset($data['file_size']) && is_numeric($data['file_size']) ? (int)$data['file_size'] : null;

        if ($url === '') {
            sendJson(['success' => false, 'error' => 'Element url is required'], 400);
        }
        if (strpos($url, 'blob:') === 0) {
            sendJson(['success' => false, 'error' => 'Temporary blob URLs cannot be saved; upload file first'], 400);
        }

        $metaPayload = [];
        if (isset($data['meta']) && is_array($data['meta'])) {
            $metaPayload = $data['meta'];
        } elseif (isset($data['data']) && is_array($data['data'])) {
            $metaPayload = $data['data'];
        }
        $metaPayload['url'] = $url;
        $metaPayload['thumbnail'] = $thumbnailUrl;
        $metaPayload['storage_type'] = $storageType;
        if ($mediaUuid) $metaPayload['media_uuid'] = $mediaUuid;
        if ($mimeType) $metaPayload['mime_type'] = $mimeType;
        if ($fileSize !== null) $metaPayload['file_size'] = $fileSize;
        $elementDataJson = json_encode($metaPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

        // Ownership guard if updating an existing element ID
        $existingStmt = $pdo->prepare("SELECT id, user_id FROM elements WHERE id = ? LIMIT 1");
        $existingStmt->execute([$id]);
        $existing = $existingStmt->fetch();
        if ($existing) {
            if (!$isStaff && $existing['user_id'] !== null && $existing['user_id'] !== $actorId) {
                sendJson(['success' => false, 'error' => 'Forbidden: cannot modify another user element'], 403);
            }
            $upd = $pdo->prepare("
                UPDATE elements
                SET category = ?, title = ?, storage_type = ?, url = ?, thumbnail_url = ?, media_uuid = ?, mime_type = ?, file_size = ?, data = ?
                WHERE id = ?
            ");
            $upd->execute([$category, $title, $storageType, $url, $thumbnailUrl, $mediaUuid, $mimeType, $fileSize, $elementDataJson, $id]);
        } else {
            $ins = $pdo->prepare("
                INSERT INTO elements (id, user_id, category, title, storage_type, url, thumbnail_url, media_uuid, mime_type, file_size, data)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $ins->execute([$id, $actorId, $category, $title, $storageType, $url, $thumbnailUrl, $mediaUuid, $mimeType, $fileSize, $elementDataJson]);
        }

        $fresh = $pdo->prepare("SELECT * FROM elements WHERE id = ? LIMIT 1");
        $fresh->execute([$id]);
        $savedRow = $fresh->fetch();

        sendJson([
            'success' => true,
            'id' => $id,
            'element' => $savedRow ? formatElementRow($savedRow) : null,
        ]);
    }

    if ($method === 'DELETE') {
        $actorId = getActorScope($authUser);
        if (!$actorId && !$isStaff) {
            sendJson(['success' => false, 'error' => 'Authentication or guest scope required'], 401);
        }
        $path = $_GET['path'] ?? '';
        $parts = explode('/', trim((string)$path, '/'));
        $id = trim((string)(end($parts) ?: ($_GET['id'] ?? '')));
        if ($id === '') {
            sendJson(['success' => false, 'error' => 'Element id required'], 400);
        }

        if ($isStaff) {
            $pdo->prepare("DELETE FROM elements WHERE id = ?")->execute([$id]);
        } else {
            $pdo->prepare("DELETE FROM elements WHERE id = ? AND user_id = ?")->execute([$id, $actorId]);
        }
        sendJson(['success' => true, 'id' => $id]);
    }

    sendJson(['success' => false, 'error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['success' => false, 'error' => $e->getMessage()], 500);
}
