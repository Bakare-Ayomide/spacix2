<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('finance');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $search = trim((string)($_GET['search'] ?? ''));
        $status = trim((string)($_GET['status'] ?? ''));
        $txType = trim((string)($_GET['tx_type'] ?? ''));
        $page = max(1, (int)($_GET['page'] ?? 1));
        $limit = min(200, max(5, (int)($_GET['limit'] ?? 25)));
        $offset = ($page - 1) * $limit;

        $where = [];
        $params = [];
        if ($search !== '') {
            $where[] = "(t.id LIKE ? OR COALESCE(t.package_name, '') LIKE ? OR COALESCE(u.email, '') LIKE ? OR COALESCE(u.name, '') LIKE ?)";
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like, $like);
        }
        if ($status !== '' && $status !== 'all') {
            $where[] = "LOWER(t.status) = LOWER(?)";
            $params[] = $status;
        }
        if ($txType !== '' && $txType !== 'all') {
            $where[] = "LOWER(t.tx_type) = LOWER(?)";
            $params[] = $txType;
        }
        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $cStmt = $pdo->prepare("SELECT COUNT(*) FROM transactions t LEFT JOIN users u ON t.user_id = u.id $whereSql");
        $cStmt->execute($params);
        $total = (int)$cStmt->fetchColumn();

        $txSql = "
            SELECT t.*, u.name AS user_name, u.email AS user_email
            FROM transactions t
            LEFT JOIN users u ON t.user_id = u.id
            $whereSql
            ORDER BY t.created_at DESC
            LIMIT $limit OFFSET $offset
        ";
        $txStmt = $pdo->prepare($txSql);
        $txStmt->execute($params);
        $transactions = $txStmt->fetchAll();

        $packages = $pdo->query("SELECT * FROM credit_packages ORDER BY sort_order ASC, price_cents ASC")->fetchAll();
        foreach ($packages as &$pkg) {
            $pkg['credits'] = (int)$pkg['credits'];
            $pkg['price_cents'] = (int)$pkg['price_cents'];
            $pkg['bonus_credits'] = (int)$pkg['bonus_credits'];
            $pkg['is_active'] = (bool)$pkg['is_active'];
        }

        $ledger = $pdo->query("
            SELECT l.*, u.name AS user_name, u.email AS user_email
            FROM credit_ledger l
            LEFT JOIN users u ON l.user_id = u.id
            ORDER BY l.created_at DESC
            LIMIT 60
        ")->fetchAll();

        $summary = $pdo->query("
            SELECT
                COALESCE(SUM(CASE WHEN LOWER(status) = 'completed' AND tx_type != 'refund' THEN amount_cents ELSE 0 END), 0) AS gross_cents,
                COALESCE(SUM(CASE WHEN LOWER(status) = 'completed' AND tx_type = 'refund' THEN amount_cents ELSE 0 END), 0) AS refund_cents,
                COALESCE(SUM(CASE WHEN LOWER(status) = 'completed' THEN credits ELSE 0 END), 0) AS credits_issued,
                COUNT(*) AS tx_count
            FROM transactions
        ")->fetch() ?: [];

        $revSeries = $pdo->query("
            SELECT DATE(created_at) AS day,
                   ROUND(COALESCE(SUM(CASE WHEN tx_type != 'refund' THEN amount_cents ELSE 0 END), 0) / 100, 2) AS revenue,
                   ROUND(COALESCE(SUM(CASE WHEN tx_type = 'refund' THEN amount_cents ELSE 0 END), 0) / 100, 2) AS refunds
            FROM transactions
            WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
            GROUP BY DATE(created_at)
            ORDER BY day ASC
        ")->fetchAll();

        sendJson([
            'transactions' => $transactions,
            'total' => $total,
            'page' => $page,
            'pages' => max(1, (int)ceil($total / $limit)),
            'packages' => $packages,
            'ledger' => $ledger,
            'summary' => [
                'gross_usd' => round(((int)($summary['gross_cents'] ?? 0)) / 100, 2),
                'refund_usd' => round(((int)($summary['refund_cents'] ?? 0)) / 100, 2),
                'credits_issued' => (int)($summary['credits_issued'] ?? 0),
                'tx_count' => (int)($summary['tx_count'] ?? 0),
            ],
            'revenue_series' => $revSeries,
        ]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PUT') {
        $action = (string)($data['action'] ?? '');

        if ($action === 'save_package') {
            $id = trim((string)($data['id'] ?? '')) ?: makeId('pkg');
            $name = trim((string)($data['name'] ?? ''));
            $credits = max(1, (int)($data['credits'] ?? 1000));
            $priceCents = max(0, (int)($data['price_cents'] ?? 999));
            $bonusCredits = max(0, (int)($data['bonus_credits'] ?? 0));
            $currency = trim((string)($data['currency'] ?? 'USD'));
            $isActive = isset($data['is_active']) ? (!empty($data['is_active']) ? 1 : 0) : 1;
            $sortOrder = (int)($data['sort_order'] ?? 10);
            if ($name === '') sendJson(['error' => 'Package name required'], 400);

            $pdo->prepare("REPLACE INTO credit_packages (id, name, credits, price_cents, currency, bonus_credits, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                ->execute([$id, $name, $credits, $priceCents, $currency, $bonusCredits, $isActive, $sortOrder]);
            logAdminAction($pdo, $adminUser, 'finance.package_save', 'credit_package', $id, ['name' => $name, 'credits' => $credits, 'price_cents' => $priceCents]);
            sendJson(['success' => true, 'id' => $id]);
        }

        if ($action === 'refund') {
            $txId = trim((string)($data['transaction_id'] ?? ''));
            if ($txId === '') sendJson(['error' => 'transaction_id required'], 400);
            $stmt = $pdo->prepare("SELECT * FROM transactions WHERE id = ? LIMIT 1");
            $stmt->execute([$txId]);
            $tx = $stmt->fetch();
            if (!$tx) sendJson(['error' => 'Transaction not found'], 404);
            if (strtolower((string)$tx['status']) === 'refunded') sendJson(['error' => 'Transaction already refunded'], 400);

            $pdo->beginTransaction();
            $pdo->prepare("UPDATE transactions SET status = 'Refunded' WHERE id = ?")->execute([$txId]);
            $refId = makeId('tx');
            $pdo->prepare("INSERT INTO transactions (id, user_id, package_name, amount, amount_cents, currency, credits, tx_type, reference_id, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'refund', ?, ?, 'Completed')")
                ->execute([
                    $refId,
                    $tx['user_id'],
                    'Refund: ' . ($tx['package_name'] ?? $txId),
                    '-' . ($tx['amount'] ?? '$0.00'),
                    (int)($tx['amount_cents'] ?? 0),
                    $tx['currency'] ?? 'USD',
                    -((int)($tx['credits'] ?? 0)),
                    $txId,
                    $data['notes'] ?? 'Admin refund'
                ]);

            if (!empty($tx['user_id']) && (int)($tx['credits'] ?? 0) > 0) {
                $uStmt = $pdo->prepare("SELECT credits FROM users WHERE id = ? FOR UPDATE");
                $uStmt->execute([$tx['user_id']]);
                $curr = (int)($uStmt->fetchColumn() ?: 0);
                $nextBal = max(0, $curr - (int)$tx['credits']);
                $pdo->prepare("UPDATE users SET credits = ? WHERE id = ?")->execute([$nextBal, $tx['user_id']]);
                $pdo->prepare("INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_type, reference_id, admin_id) VALUES (?, ?, ?, ?, ?, 'refund', ?, ?)")
                    ->execute([makeId('cl'), $tx['user_id'], -((int)$tx['credits']), $nextBal, 'Refund for transaction ' . $txId, $txId, $adminUser['id']]);
            }
            $pdo->commit();
            logAdminAction($pdo, $adminUser, 'finance.refund', 'transaction', $txId, ['refund_id' => $refId]);
            sendJson(['success' => true, 'refund_id' => $refId]);
        }

        if ($action === 'record_transaction') {
            $userId = trim((string)($data['user_id'] ?? ''));
            $packageName = trim((string)($data['package_name'] ?? 'Manual Credit Grant'));
            $amountCents = max(0, (int)($data['amount_cents'] ?? 0));
            $credits = (int)($data['credits'] ?? 0);
            $txType = (string)($data['tx_type'] ?? 'adjustment');
            if ($userId === '') sendJson(['error' => 'user_id required'], 400);

            $pdo->beginTransaction();
            $uStmt = $pdo->prepare("SELECT credits FROM users WHERE id = ? FOR UPDATE");
            $uStmt->execute([$userId]);
            $uRow = $uStmt->fetch();
            if (!$uRow) {
                $pdo->rollBack();
                sendJson(['error' => 'User not found'], 404);
            }
            $nextBal = max(0, (int)$uRow['credits'] + $credits);
            $txId = makeId('tx');
            $amountFmt = '$' . number_format($amountCents / 100, 2);
            $pdo->prepare("INSERT INTO transactions (id, user_id, package_name, amount, amount_cents, currency, credits, tx_type, payment_method, notes, status) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, 'admin', ?, 'Completed')")
                ->execute([$txId, $userId, $packageName, $amountFmt, $amountCents, $credits, $txType, $data['notes'] ?? 'Recorded by admin']);
            $pdo->prepare("UPDATE users SET credits = ? WHERE id = ?")->execute([$nextBal, $userId]);
            $pdo->prepare("INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_type, reference_id, admin_id) VALUES (?, ?, ?, ?, ?, 'transaction', ?, ?)")
                ->execute([makeId('cl'), $userId, $credits, $nextBal, $packageName, $txId, $adminUser['id']]);
            $pdo->commit();

            logAdminAction($pdo, $adminUser, 'finance.record_tx', 'transaction', $txId, ['user_id' => $userId, 'credits' => $credits, 'amount_cents' => $amountCents]);
            sendJson(['success' => true, 'id' => $txId, 'balance_after' => $nextBal]);
        }

        sendJson(['error' => 'Unknown finance action'], 400);
    }

    if ($method === 'DELETE') {
        $id = trim((string)($_GET['id'] ?? ($data['id'] ?? '')));
        if ($id === '') sendJson(['error' => 'Package id required'], 400);
        $pdo->prepare("DELETE FROM credit_packages WHERE id = ?")->execute([$id]);
        logAdminAction($pdo, $adminUser, 'finance.package_delete', 'credit_package', $id);
        sendJson(['success' => true]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    sendJson(['error' => $e->getMessage()], 500);
}
