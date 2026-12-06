<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('moderation');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $reports = $pdo->query("
            SELECT cr.*, u.name AS reported_user_name, u.email AS reported_user_email
            FROM content_reports cr
            LEFT JOIN users u ON cr.reported_user_id = u.id
            ORDER BY FIELD(cr.status, 'pending', 'reviewed', 'resolved', 'dismissed'), cr.created_at DESC
            LIMIT 100
        ")->fetchAll();

        $communityRuns = $pdo->query("
            SELECT r.id, r.type, r.model, r.prompt, r.result_url, r.status, r.is_featured, r.moderation_status, r.created_at,
                   u.id AS user_id, u.name AS user_name, u.email AS user_email
            FROM runs r
            LEFT JOIN users u ON r.user_id = u.id
            ORDER BY r.is_featured DESC, r.created_at DESC
            LIMIT 60
        ")->fetchAll();

        $communityElements = $pdo->query("
            SELECT e.*, u.name AS user_name, u.email AS user_email
            FROM elements e
            LEFT JOIN users u ON e.user_id = u.id
            ORDER BY e.is_featured DESC, e.created_at DESC
            LIMIT 60
        ")->fetchAll();

        sendJson([
            'reports' => $reports,
            'runs' => $communityRuns,
            'elements' => $communityElements
        ]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PATCH') {
        $action = (string)($data['action'] ?? '');

        if ($action === 'resolve_report') {
            $id = trim((string)($data['id'] ?? ''));
            $status = trim((string)($data['status'] ?? 'resolved'));
            $notes = trim((string)($data['resolution_notes'] ?? ''));
            $removeContent = !empty($data['remove_content']);
            $restrictUser = !empty($data['restrict_user']);

            $rStmt = $pdo->prepare("SELECT * FROM content_reports WHERE id = ? LIMIT 1");
            $rStmt->execute([$id]);
            $rep = $rStmt->fetch();
            if (!$rep) sendJson(['error' => 'Report not found'], 404);

            $pdo->prepare("UPDATE content_reports SET status = ?, moderator_id = ?, resolution_notes = ?, resolved_at = NOW() WHERE id = ?")
                ->execute([$status, $adminUser['id'], $notes, $id]);

            if ($removeContent) {
                $tbl = $rep['content_type'] === 'element' ? 'elements' : 'runs';
                $pdo->prepare("UPDATE `$tbl` SET moderation_status = 'removed', is_featured = 0 WHERE id = ?")->execute([$rep['content_id']]);
            }
            if ($restrictUser && !empty($rep['reported_user_id'])) {
                $pdo->prepare("UPDATE users SET status = 'Suspended', suspended_reason = ? WHERE id = ? AND role != 'Super Admin'")
                    ->execute(['Moderation action: ' . ($notes ?: $rep['reason']), $rep['reported_user_id']]);
            }

            logAdminAction($pdo, $adminUser, 'moderation.resolve_report', 'content_report', $id, ['status' => $status, 'remove_content' => $removeContent, 'restrict_user' => $restrictUser]);
            sendJson(['success' => true]);
        }

        if ($action === 'moderate_item') {
            $contentType = $data['content_type'] === 'element' ? 'elements' : 'runs';
            $contentId = trim((string)($data['content_id'] ?? ''));
            if ($contentId === '') sendJson(['error' => 'content_id required'], 400);

            if (array_key_exists('is_featured', $data)) {
                $pdo->prepare("UPDATE `$contentType` SET is_featured = ? WHERE id = ?")->execute([!empty($data['is_featured']) ? 1 : 0, $contentId]);
            }
            if (array_key_exists('moderation_status', $data)) {
                $pdo->prepare("UPDATE `$contentType` SET moderation_status = ? WHERE id = ?")->execute([(string)$data['moderation_status'], $contentId]);
            }
            logAdminAction($pdo, $adminUser, 'moderation.item_update', $contentType, $contentId, $data);
            sendJson(['success' => true]);
        }

        sendJson(['error' => 'Unknown moderation action'], 400);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
