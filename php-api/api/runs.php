<?php
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = getDB();
if (!$pdo) sendJson(['success' => false, 'error' => 'Database unavailable'], 503);

$authUser = getAuthenticatedUser($pdo);
$STAFF_ROLES = ['Super Admin', 'Admin', 'Moderator'];
$isStaff = $authUser && in_array((string)$authUser['role'], $STAFF_ROLES, true);

function formatRunRow(array $r): array {
    $meta = null;
    if (!empty($r['metadata'])) {
        $decoded = json_decode((string)$r['metadata'], true);
        if (is_array($decoded)) $meta = $decoded;
    }
    $appId = !empty($r['app_id']) ? (string)$r['app_id'] : (string)($meta['app'] ?? ($meta['app_id'] ?? ''));
    return [
        'id' => (string)$r['id'],
        'user_id' => $r['user_id'] ? (string)$r['user_id'] : null,
        'app_id' => $appId,
        'type' => (string)$r['type'],
        'provider_id' => $r['provider_id'] ?? null,
        'model' => $r['model'] ?? null,
        'prompt' => $r['prompt'] ?? '',
        'result_url' => $r['result_url'] ?? '',
        'media_uuid' => $r['media_uuid'] ?? null,
        'status' => (string)$r['status'],
        'cost' => (int)($r['cost'] ?? 0),
        'latency_ms' => isset($r['latency_ms']) ? (int)$r['latency_ms'] : null,
        'error_message' => $r['error_message'] ?? null,
        'metadata' => $meta ?: new stdClass(),
        'created_at' => $r['created_at'],
    ];
}

try {
    if ($method === 'GET') {
        $actorId = getActorScope($authUser);
        $appFilter = trim((string)($_GET['app'] ?? ''));

        $where = [];
        $params = [];

        if ($actorId !== null) {
            $where[] = "user_id = ?";
            $params[] = $actorId;
        } elseif ($isStaff && !empty($_GET['all'])) {
            // Staff query all
        } else {
            sendJson([]);
        }

        if ($appFilter !== '') {
            $where[] = "app_id = ?";
            $params[] = $appFilter;
        }

        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';
        $stmt = $pdo->prepare("SELECT * FROM runs $whereSql ORDER BY created_at DESC LIMIT 120");
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        sendJson(array_map('formatRunRow', $rows));
    }

    if ($method === 'POST' || $method === 'PUT') {
        $data = readJsonBody();
        $actorId = getActorScope($authUser, $data);
        if (!$actorId) {
            sendJson(['success' => false, 'error' => 'Session or guest identity required'], 401);
        }

        $id = trim((string)($data['id'] ?? ''));
        if ($id === '') $id = makeId('run');
        $appId = trim((string)($data['app_id'] ?? ($data['metadata']['app'] ?? '')));
        $type = trim((string)($data['type'] ?? 'image'));
        $providerId = trim((string)($data['provider_id'] ?? 'runware'));
        $model = trim((string)($data['model'] ?? 'bfl:flux@3-image-klein'));
        $prompt = (string)($data['prompt'] ?? '');
        $resultUrl = (string)($data['result_url'] ?? '');
        $mediaUuid = !empty($data['media_uuid']) ? substr(trim((string)$data['media_uuid']), 0, 120) : null;
        $status = (string)($data['status'] ?? 'Completed');
        $cost = (int)($data['cost'] ?? 4);
        $metadata = isset($data['metadata']) ? json_encode($data['metadata'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) : null;

        $existingStmt = $pdo->prepare("SELECT id, user_id FROM runs WHERE id = ? LIMIT 1");
        $existingStmt->execute([$id]);
        $existing = $existingStmt->fetch();
        if ($existing) {
            if (!$isStaff && $existing['user_id'] !== null && $existing['user_id'] !== $actorId) {
                sendJson(['success' => false, 'error' => 'Forbidden: cannot overwrite another user run'], 403);
            }
            $pdo->prepare("
                UPDATE runs
                SET app_id = ?, type = ?, provider_id = ?, model = ?, prompt = ?, result_url = ?, media_uuid = ?, status = ?, cost = ?, metadata = ?
                WHERE id = ?
            ")->execute([$appId ?: null, $type, $providerId, $model, $prompt, $resultUrl, $mediaUuid, $status, $cost, $metadata, $id]);
        } else {
            $pdo->prepare("
                INSERT INTO runs (id, user_id, app_id, type, provider_id, model, prompt, result_url, media_uuid, status, cost, metadata)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ")->execute([$id, $actorId, $appId ?: null, $type, $providerId, $model, $prompt, $resultUrl, $mediaUuid, $status, $cost, $metadata]);
        }

        sendJson(['success' => true, 'id' => $id]);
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
            sendJson(['success' => false, 'error' => 'Run id required'], 400);
        }

        if ($isStaff) {
            $pdo->prepare("DELETE FROM runs WHERE id = ?")->execute([$id]);
        } else {
            $pdo->prepare("DELETE FROM runs WHERE id = ? AND user_id = ?")->execute([$id, $actorId]);
        }
        sendJson(['success' => true, 'id' => $id]);
    }

    sendJson(['success' => false, 'error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['success' => false, 'error' => $e->getMessage()], 500);
}
