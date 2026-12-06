<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('generations');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $search = trim((string)($_GET['search'] ?? ''));
        $type = trim((string)($_GET['type'] ?? ''));
        $status = trim((string)($_GET['status'] ?? ''));
        $provider = trim((string)($_GET['provider_id'] ?? ''));
        $page = max(1, (int)($_GET['page'] ?? 1));
        $limit = min(200, max(5, (int)($_GET['limit'] ?? 25)));
        $offset = ($page - 1) * $limit;

        $where = [];
        $params = [];
        if ($search !== '') {
            $where[] = "(r.prompt LIKE ? OR r.model LIKE ? OR r.id LIKE ? OR COALESCE(u.email, '') LIKE ?)";
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like, $like);
        }
        if ($type !== '' && $type !== 'all') {
            $where[] = "LOWER(r.type) LIKE LOWER(?)";
            $params[] = '%' . $type . '%';
        }
        if ($status !== '' && $status !== 'all') {
            $where[] = "LOWER(r.status) = LOWER(?)";
            $params[] = $status;
        }
        if ($provider !== '' && $provider !== 'all') {
            $where[] = "r.provider_id = ?";
            $params[] = $provider;
        }

        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $cStmt = $pdo->prepare("SELECT COUNT(*) FROM runs r LEFT JOIN users u ON r.user_id = u.id $whereSql");
        $cStmt->execute($params);
        $total = (int)$cStmt->fetchColumn();

        $sql = "
            SELECT r.*, u.name AS user_name, u.email AS user_email
            FROM runs r
            LEFT JOIN users u ON r.user_id = u.id
            $whereSql
            ORDER BY r.created_at DESC
            LIMIT $limit OFFSET $offset
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $items = $stmt->fetchAll();
        foreach ($items as &$item) {
            $item['cost'] = (int)$item['cost'];
            $item['is_featured'] = (bool)($item['is_featured'] ?? false);
            $item['metadata'] = $item['metadata'] ? json_decode($item['metadata'], true) : null;
        }

        $summary = $pdo->query("
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(status) = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN LOWER(status) IN ('failed', 'error') THEN 1 ELSE 0 END) AS failed,
                SUM(CASE WHEN LOWER(status) IN ('queued', 'processing', 'running') THEN 1 ELSE 0 END) AS active
            FROM runs
        ")->fetch();

        sendJson([
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'pages' => max(1, (int)ceil($total / $limit)),
            'summary' => $summary
        ]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PATCH') {
        $id = trim((string)($data['id'] ?? ''));
        $action = (string)($data['action'] ?? '');
        if ($id === '') sendJson(['error' => 'Generation id required'], 400);

        if ($action === 'retry') {
            $pdo->prepare("UPDATE runs SET status = 'Queued', error_message = NULL WHERE id = ?")->execute([$id]);
            logAdminAction($pdo, $adminUser, 'generation.retry', 'run', $id);
            sendJson(['success' => true, 'status' => 'Queued']);
        } elseif ($action === 'cancel') {
            $pdo->prepare("UPDATE runs SET status = 'Cancelled' WHERE id = ?")->execute([$id]);
            logAdminAction($pdo, $adminUser, 'generation.cancel', 'run', $id);
            sendJson(['success' => true, 'status' => 'Cancelled']);
        } elseif ($action === 'toggle_featured') {
            $val = !empty($data['is_featured']) ? 1 : 0;
            $pdo->prepare("UPDATE runs SET is_featured = ? WHERE id = ?")->execute([$val, $id]);
            logAdminAction($pdo, $adminUser, 'generation.feature', 'run', $id, ['is_featured' => $val]);
            sendJson(['success' => true, 'is_featured' => (bool)$val]);
        } elseif ($action === 'moderate') {
            $modStatus = (string)($data['moderation_status'] ?? 'approved');
            $pdo->prepare("UPDATE runs SET moderation_status = ? WHERE id = ?")->execute([$modStatus, $id]);
            logAdminAction($pdo, $adminUser, 'generation.moderate', 'run', $id, ['moderation_status' => $modStatus]);
            sendJson(['success' => true, 'moderation_status' => $modStatus]);
        }
        sendJson(['error' => 'Unknown action'], 400);
    }

    if ($method === 'DELETE') {
        $id = trim((string)($_GET['id'] ?? ($data['id'] ?? '')));
        if ($id === '') sendJson(['error' => 'Generation id required'], 400);
        $pdo->prepare("DELETE FROM runs WHERE id = ?")->execute([$id]);
        logAdminAction($pdo, $adminUser, 'generation.delete', 'run', $id);
        sendJson(['success' => true]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
