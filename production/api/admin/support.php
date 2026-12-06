<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('support');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $ticketId = trim((string)($_GET['id'] ?? ''));
        if ($ticketId !== '') {
            $tStmt = $pdo->prepare("SELECT * FROM support_tickets WHERE id = ? LIMIT 1");
            $tStmt->execute([$ticketId]);
            $ticket = $tStmt->fetch();
            if (!$ticket) sendJson(['error' => 'Ticket not found'], 404);

            $mStmt = $pdo->prepare("SELECT * FROM support_ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC");
            $mStmt->execute([$ticketId]);
            $msgs = $mStmt->fetchAll();
            foreach ($msgs as &$m) $m['is_internal_note'] = (bool)$m['is_internal_note'];
            sendJson(['ticket' => $ticket, 'messages' => $msgs]);
        }

        $status = trim((string)($_GET['status'] ?? ''));
        $where = $status !== '' && $status !== 'all' ? 'WHERE t.status = ?' : '';
        $stmt = $pdo->prepare("
            SELECT t.*, u.name AS user_name,
                   (SELECT COUNT(*) FROM support_ticket_messages m WHERE m.ticket_id = t.id) AS message_count
            FROM support_tickets t
            LEFT JOIN users u ON t.user_id = u.id
            $where
            ORDER BY FIELD(t.status, 'open', 'in_progress', 'resolved', 'closed'), t.updated_at DESC
            LIMIT 100
        ");
        $stmt->execute($where ? [$status] : []);
        sendJson(['tickets' => $stmt->fetchAll()]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PATCH') {
        $action = (string)($data['action'] ?? '');

        if ($action === 'reply') {
            $ticketId = trim((string)($data['ticket_id'] ?? ''));
            $message = trim((string)($data['message'] ?? ''));
            $internal = !empty($data['is_internal_note']) ? 1 : 0;
            if ($ticketId === '' || $message === '') sendJson(['error' => 'ticket_id and message required'], 400);

            $mId = makeId('stm');
            $pdo->prepare("INSERT INTO support_ticket_messages (id, ticket_id, sender_id, sender_role, is_internal_note, message) VALUES (?, ?, ?, 'admin', ?, ?)")
                ->execute([$mId, $ticketId, $adminUser['id'], $internal, $message]);

            if (!$internal) {
                $pdo->prepare("UPDATE support_tickets SET status = CASE WHEN status = 'open' THEN 'in_progress' ELSE status END WHERE id = ?")->execute([$ticketId]);
            }
            logAdminAction($pdo, $adminUser, 'support.reply', 'support_ticket', $ticketId, ['internal' => (bool)$internal]);
            sendJson(['success' => true, 'id' => $mId]);
        }

        if ($action === 'update') {
            $ticketId = trim((string)($data['id'] ?? ''));
            if ($ticketId === '') sendJson(['error' => 'Ticket id required'], 400);
            $pdo->prepare("UPDATE support_tickets SET status = COALESCE(?, status), priority = COALESCE(?, priority), assigned_admin_id = COALESCE(?, assigned_admin_id) WHERE id = ?")
                ->execute([
                    $data['status'] ?? null,
                    $data['priority'] ?? null,
                    $data['assigned_admin_id'] ?? null,
                    $ticketId
                ]);
            logAdminAction($pdo, $adminUser, 'support.update', 'support_ticket', $ticketId, $data);
            sendJson(['success' => true]);
        }

        if ($action === 'create') {
            $email = trim((string)($data['user_email'] ?? $adminUser['email']));
            $subject = trim((string)($data['subject'] ?? ''));
            $message = trim((string)($data['message'] ?? ''));
            if ($subject === '' || $message === '') sendJson(['error' => 'subject and message required'], 400);
            $tid = makeId('tkt');
            $pdo->prepare("INSERT INTO support_tickets (id, user_id, user_email, subject, category, priority, status) VALUES (?, ?, ?, ?, ?, ?, 'open')")
                ->execute([$tid, $data['user_id'] ?? null, $email, $subject, $data['category'] ?? 'general', $data['priority'] ?? 'medium']);
            $pdo->prepare("INSERT INTO support_ticket_messages (id, ticket_id, sender_id, sender_role, is_internal_note, message) VALUES (?, ?, ?, 'user', 0, ?)")
                ->execute([makeId('stm'), $tid, $data['user_id'] ?? null, $message]);
            logAdminAction($pdo, $adminUser, 'support.create', 'support_ticket', $tid);
            sendJson(['success' => true, 'id' => $tid]);
        }

        sendJson(['error' => 'Unknown support action'], 400);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
