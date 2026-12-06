<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('users');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $id = isset($_GET['id']) ? trim((string)$_GET['id']) : '';
        if ($id !== '') {
            $uStmt = $pdo->prepare("
                SELECT id, name, email, role, credits, status, email_verified, subscription_tier,
                       country, country_code, city, latitude, longitude, suspended_reason, last_active_at, created_at
                FROM users WHERE id = ? LIMIT 1
            ");
            $uStmt->execute([$id]);
            $user = $uStmt->fetch();
            if (!$user) sendJson(['error' => 'User not found'], 404);

            $user['credits'] = (int)$user['credits'];
            $user['email_verified'] = (bool)$user['email_verified'];

            $runsStmt = $pdo->prepare("SELECT id, type, model, prompt, status, cost, latency_ms, created_at FROM runs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50");
            $runsStmt->execute([$id]);

            $txStmt = $pdo->prepare("SELECT id, package_name, amount, amount_cents, credits, tx_type, status, created_at FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50");
            $txStmt->execute([$id]);

            $ledgerStmt = $pdo->prepare("SELECT id, delta, balance_after, reason, admin_id, created_at FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 50");
            $ledgerStmt->execute([$id]);

            $actStmt = $pdo->prepare("SELECT id, action, app_id, ip_address, country, created_at FROM user_activity_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50");
            $actStmt->execute([$id]);

            $runSummaryStmt = $pdo->prepare("SELECT COUNT(*) AS total, COALESCE(SUM(cost), 0) AS total_credits FROM runs WHERE user_id = ?");
            $runSummaryStmt->execute([$id]);
            $runSummary = $runSummaryStmt->fetch() ?: ['total' => 0, 'total_credits' => 0];

            sendJson([
                'user' => $user,
                'runs' => $runsStmt->fetchAll(),
                'transactions' => $txStmt->fetchAll(),
                'ledger' => $ledgerStmt->fetchAll(),
                'activity' => $actStmt->fetchAll(),
                'analytics' => [
                    'total_runs' => (int)$runSummary['total'],
                    'credits_spent' => (int)$runSummary['total_credits'],
                ]
            ]);
        }

        $search = trim((string)($_GET['search'] ?? ''));
        $role = trim((string)($_GET['role'] ?? ''));
        $status = trim((string)($_GET['status'] ?? ''));
        $tier = trim((string)($_GET['tier'] ?? ''));
        $page = max(1, (int)($_GET['page'] ?? 1));
        $limit = min(200, max(5, (int)($_GET['limit'] ?? 25)));
        $offset = ($page - 1) * $limit;

        $allowedSort = ['created_at', 'name', 'email', 'role', 'credits', 'status', 'last_active_at'];
        $sort = in_array($_GET['sort'] ?? '', $allowedSort, true) ? $_GET['sort'] : 'created_at';
        $dir = strtoupper($_GET['dir'] ?? 'DESC') === 'ASC' ? 'ASC' : 'DESC';

        $where = [];
        $params = [];

        if ($search !== '') {
            $where[] = "(name LIKE ? OR email LIKE ? OR id LIKE ? OR COALESCE(country, '') LIKE ?)";
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like, $like);
        }
        if ($role !== '' && $role !== 'all') {
            $where[] = "role = ?";
            $params[] = $role;
        }
        if ($status !== '' && $status !== 'all') {
            $where[] = "LOWER(status) = LOWER(?)";
            $params[] = $status;
        }
        if ($tier !== '' && $tier !== 'all') {
            $where[] = "subscription_tier = ?";
            $params[] = $tier;
        }

        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $cStmt = $pdo->prepare("SELECT COUNT(*) FROM users $whereSql");
        $cStmt->execute($params);
        $total = (int)$cStmt->fetchColumn();

        $sql = "
            SELECT id, name, email, role, credits, status, email_verified, subscription_tier,
                   country, country_code, city, suspended_reason, last_active_at, created_at
            FROM users
            $whereSql
            ORDER BY $sort $dir
            LIMIT $limit OFFSET $offset
        ";
        $listStmt = $pdo->prepare($sql);
        $listStmt->execute($params);
        $items = $listStmt->fetchAll();
        foreach ($items as &$item) {
            $item['credits'] = (int)$item['credits'];
            $item['email_verified'] = (bool)$item['email_verified'];
        }

        // Legacy bare-array support if ?format=array
        if (($_GET['format'] ?? '') === 'array') {
            sendJson($items);
        }

        sendJson([
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'pages' => max(1, (int)ceil($total / $limit)),
        ]);
    }

    $data = readJsonBody();

    if ($method === 'POST') {
        $action = $data['action'] ?? 'create';

        if ($action === 'adjust_credits') {
            $userId = trim((string)($data['user_id'] ?? ''));
            $delta = (int)($data['delta'] ?? 0);
            $reason = trim((string)($data['reason'] ?? 'Admin credit adjustment'));
            if ($userId === '' || $delta === 0) {
                sendJson(['error' => 'user_id and non-zero delta required'], 400);
            }

            $pdo->beginTransaction();
            $uStmt = $pdo->prepare("SELECT id, name, credits FROM users WHERE id = ? FOR UPDATE");
            $uStmt->execute([$userId]);
            $target = $uStmt->fetch();
            if (!$target) {
                $pdo->rollBack();
                sendJson(['error' => 'User not found'], 404);
            }
            $newBalance = max(0, (int)$target['credits'] + $delta);
            $pdo->prepare("UPDATE users SET credits = ? WHERE id = ?")->execute([$newBalance, $userId]);
            $pdo->prepare("INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_type, admin_id) VALUES (?, ?, ?, ?, ?, 'admin_adjustment', ?)")
                ->execute([makeId('cl'), $userId, $delta, $newBalance, $reason, $adminUser['id']]);
            $pdo->commit();

            logAdminAction($pdo, $adminUser, 'user.adjust_credits', 'user', $userId, ['delta' => $delta, 'balance_after' => $newBalance, 'reason' => $reason]);
            sendJson(['success' => true, 'credits' => $newBalance]);
        }

        if ($action === 'bulk') {
            $ids = is_array($data['ids'] ?? null) ? $data['ids'] : [];
            $bulkOp = (string)($data['operation'] ?? '');
            if (empty($ids)) sendJson(['error' => 'No user IDs provided'], 400);

            $safeIds = array_values(array_filter(array_map('strval', $ids), function ($id) use ($adminUser) {
                return $id !== '' && $id !== $adminUser['id'];
            }));
            if (empty($safeIds)) sendJson(['error' => 'Cannot perform bulk destructive operation on current admin account'], 400);

            $placeholders = implode(',', array_fill(0, count($safeIds), '?'));
            if ($bulkOp === 'suspend') {
                $pdo->prepare("UPDATE users SET status = 'Suspended', suspended_reason = 'Bulk admin suspension' WHERE id IN ($placeholders) AND role != 'Super Admin'")->execute($safeIds);
            } elseif ($bulkOp === 'activate') {
                $pdo->prepare("UPDATE users SET status = 'Active', suspended_reason = NULL WHERE id IN ($placeholders)")->execute($safeIds);
            } elseif ($bulkOp === 'verify') {
                $pdo->prepare("UPDATE users SET email_verified = 1 WHERE id IN ($placeholders)")->execute($safeIds);
            } else {
                sendJson(['error' => 'Unsupported bulk operation'], 400);
            }

            logAdminAction($pdo, $adminUser, 'user.bulk_' . $bulkOp, 'user', implode(',', $safeIds), ['count' => count($safeIds)]);
            sendJson(['success' => true, 'updated' => count($safeIds)]);
        }

        // Default POST: create user
        $name = trim((string)($data['name'] ?? ''));
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $password = (string)($data['password'] ?? '');
        $role = trim((string)($data['role'] ?? 'Creator'));
        $credits = max(0, (int)($data['credits'] ?? 1000));
        if ($name === '' || $email === '' || strlen($password) < 6) {
            sendJson(['error' => 'Valid name, email and password (min 6 chars) required'], 400);
        }

        $chk = $pdo->prepare("SELECT id FROM users WHERE LOWER(email) = ?");
        $chk->execute([$email]);
        if ($chk->fetch()) sendJson(['error' => 'Email already exists'], 400);

        $newId = makeId('u');
        $hash = password_hash($password, PASSWORD_BCRYPT);
        $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, credits, status, email_verified, subscription_tier, country, country_code) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?)")
            ->execute([
                $newId,
                $name,
                $email,
                $hash,
                $role,
                $credits,
                !empty($data['email_verified']) ? 1 : 0,
                $data['subscription_tier'] ?? 'free',
                $data['country'] ?? null,
                $data['country_code'] ?? null
            ]);
        logAdminAction($pdo, $adminUser, 'user.create', 'user', $newId, ['email' => $email, 'role' => $role]);
        sendJson(['success' => true, 'id' => $newId]);
    }

    if ($method === 'PUT' || $method === 'PATCH') {
        $id = trim((string)($data['id'] ?? ''));
        if ($id === '') sendJson(['error' => 'User id required'], 400);

        $uStmt = $pdo->prepare("SELECT * FROM users WHERE id = ? LIMIT 1");
        $uStmt->execute([$id]);
        $existing = $uStmt->fetch();
        if (!$existing) sendJson(['error' => 'User not found'], 404);

        // Safeguard: cannot demote or suspend the last active Super Admin
        $nextRole = isset($data['role']) ? trim((string)$data['role']) : $existing['role'];
        $nextStatus = isset($data['status']) ? trim((string)$data['status']) : $existing['status'];
        if ($existing['role'] === 'Super Admin' && ($nextRole !== 'Super Admin' || strtolower($nextStatus) !== 'active')) {
            $saCount = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'Super Admin' AND LOWER(status) = 'active'")->fetchColumn();
            if ($saCount <= 1) {
                sendJson(['error' => 'Cannot demote or suspend the last active Super Admin'], 400);
            }
        }

        $fields = [];
        $vals = [];
        $updatable = ['name', 'role', 'status', 'subscription_tier', 'country', 'country_code', 'city', 'suspended_reason'];
        foreach ($updatable as $col) {
            if (array_key_exists($col, $data)) {
                $fields[] = "`$col` = ?";
                $vals[] = $data[$col];
            }
        }
        if (array_key_exists('email_verified', $data)) {
            $fields[] = "`email_verified` = ?";
            $vals[] = !empty($data['email_verified']) ? 1 : 0;
        }
        if (array_key_exists('credits', $data) && (int)$data['credits'] !== (int)$existing['credits']) {
            $newCredits = max(0, (int)$data['credits']);
            $delta = $newCredits - (int)$existing['credits'];
            $fields[] = "`credits` = ?";
            $vals[] = $newCredits;
            $pdo->prepare("INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_type, admin_id) VALUES (?, ?, ?, ?, ?, 'admin_edit', ?)")
                ->execute([makeId('cl'), $id, $delta, $newCredits, $data['credit_reason'] ?? 'Profile credit update', $adminUser['id']]);
        }

        if (empty($fields)) sendJson(['error' => 'No valid fields to update'], 400);

        $vals[] = $id;
        $pdo->prepare("UPDATE users SET " . implode(', ', $fields) . " WHERE id = ?")->execute($vals);

        logAdminAction($pdo, $adminUser, 'user.update', 'user', $id, $data);
        sendJson(['success' => true]);
    }

    if ($method === 'DELETE') {
        $id = trim((string)($_GET['id'] ?? ($data['id'] ?? '')));
        if ($id === '') sendJson(['error' => 'User id required'], 400);
        if ($id === $adminUser['id']) {
            sendJson(['error' => 'Safeguard: You cannot delete your own currently authenticated admin account'], 400);
        }

        $uStmt = $pdo->prepare("SELECT id, email, role FROM users WHERE id = ?");
        $uStmt->execute([$id]);
        $target = $uStmt->fetch();
        if (!$target) sendJson(['error' => 'User not found'], 404);

        if ($target['role'] === 'Super Admin') {
            $saCount = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'Super Admin'")->fetchColumn();
            if ($saCount <= 1) sendJson(['error' => 'Safeguard: Cannot delete the last Super Admin account'], 400);
        }

        $pdo->prepare("DELETE FROM sessions WHERE user_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM users WHERE id = ?")->execute([$id]);
        logAdminAction($pdo, $adminUser, 'user.delete', 'user', $id, ['email' => $target['email']]);
        sendJson(['success' => true]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
