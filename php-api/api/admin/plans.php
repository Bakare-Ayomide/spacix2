<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('plans');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $plans = $pdo->query("SELECT * FROM subscription_plans ORDER BY sort_order ASC, price_monthly_cents ASC")->fetchAll();
        foreach ($plans as &$p) {
            $p['price_monthly_cents'] = (int)$p['price_monthly_cents'];
            $p['price_yearly_cents'] = (int)$p['price_yearly_cents'];
            $p['monthly_credits'] = (int)$p['monthly_credits'];
            $p['max_concurrent_jobs'] = (int)$p['max_concurrent_jobs'];
            $p['trial_days'] = (int)$p['trial_days'];
            $p['is_active'] = (bool)$p['is_active'];
            $p['features'] = $p['features_json'] ? json_decode($p['features_json'], true) : [];
            $p['allowed_models'] = $p['allowed_models_json'] ? json_decode($p['allowed_models_json'], true) : [];
        }

        $subs = $pdo->query("
            SELECT s.*, u.name AS user_name, u.email AS user_email, p.name AS plan_name, p.slug AS plan_slug
            FROM subscriptions s
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN subscription_plans p ON s.plan_id = p.id
            ORDER BY s.created_at DESC
            LIMIT 100
        ")->fetchAll();

        $tierDistribution = $pdo->query("
            SELECT COALESCE(NULLIF(subscription_tier, ''), 'free') AS tier, COUNT(*) AS users_count
            FROM users
            GROUP BY COALESCE(NULLIF(subscription_tier, ''), 'free')
            ORDER BY users_count DESC
        ")->fetchAll();

        sendJson([
            'plans' => $plans,
            'subscriptions' => $subs,
            'tier_distribution' => $tierDistribution,
        ]);
    }

    $data = readJsonBody();
    if ($method === 'POST' || $method === 'PUT') {
        $action = (string)($data['action'] ?? 'save_plan');

        if ($action === 'assign_subscription') {
            $userId = trim((string)($data['user_id'] ?? ''));
            $planId = trim((string)($data['plan_id'] ?? ''));
            $cycle = trim((string)($data['billing_cycle'] ?? 'monthly'));
            $status = trim((string)($data['status'] ?? 'active'));
            if ($userId === '' || $planId === '') sendJson(['error' => 'user_id and plan_id required'], 400);

            $pStmt = $pdo->prepare("SELECT * FROM subscription_plans WHERE id = ? LIMIT 1");
            $pStmt->execute([$planId]);
            $plan = $pStmt->fetch();
            if (!$plan) sendJson(['error' => 'Plan not found'], 404);

            $subId = trim((string)($data['id'] ?? '')) ?: makeId('sub');
            $endOffset = $cycle === 'yearly' ? '+1 year' : '+1 month';
            $periodEnd = date('Y-m-d H:i:s', strtotime($endOffset));
            $trialEnd = ((int)$plan['trial_days'] > 0 && $status === 'trialing') ? date('Y-m-d H:i:s', strtotime('+' . (int)$plan['trial_days'] . ' days')) : null;

            $pdo->prepare("REPLACE INTO subscriptions (id, user_id, plan_id, status, billing_cycle, current_period_start, current_period_end, trial_ends_at, auto_renew) VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, ?)")
                ->execute([$subId, $userId, $planId, $status, $cycle, $periodEnd, $trialEnd, !empty($data['auto_renew']) ? 1 : 0]);
            $pdo->prepare("UPDATE users SET subscription_tier = ? WHERE id = ?")->execute([$plan['slug'], $userId]);

            logAdminAction($pdo, $adminUser, 'plan.assign_subscription', 'subscription', $subId, ['user_id' => $userId, 'plan' => $plan['slug'], 'status' => $status]);
            sendJson(['success' => true, 'id' => $subId]);
        }

        if ($action === 'update_subscription_status') {
            $subId = trim((string)($data['id'] ?? ''));
            $status = trim((string)($data['status'] ?? 'cancelled'));
            if ($subId === '') sendJson(['error' => 'Subscription id required'], 400);
            $pdo->prepare("UPDATE subscriptions SET status = ?, auto_renew = ? WHERE id = ?")
                ->execute([$status, $status === 'cancelled' ? 0 : 1, $subId]);
            if ($status === 'cancelled') {
                $uId = $pdo->prepare("SELECT user_id FROM subscriptions WHERE id = ?");
                $uId->execute([$subId]);
                $uidVal = $uId->fetchColumn();
                if ($uidVal) $pdo->prepare("UPDATE users SET subscription_tier = 'free' WHERE id = ?")->execute([$uidVal]);
            }
            logAdminAction($pdo, $adminUser, 'plan.subscription_status', 'subscription', $subId, ['status' => $status]);
            sendJson(['success' => true]);
        }

        // Save or update plan
        $id = trim((string)($data['id'] ?? '')) ?: makeId('plan');
        $name = trim((string)($data['name'] ?? ''));
        $slug = trim((string)($data['slug'] ?? strtolower(preg_replace('/[^a-z0-9]+/i', '-', $name))));
        if ($name === '' || $slug === '') sendJson(['error' => 'Plan name and slug required'], 400);

        $featuresJson = json_encode($data['features'] ?? []);
        $modelsJson = json_encode($data['allowed_models'] ?? ['*']);
        $pdo->prepare("
            REPLACE INTO subscription_plans (id, name, slug, price_monthly_cents, price_yearly_cents, monthly_credits, max_concurrent_jobs, features_json, allowed_models_json, trial_days, is_active, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ")->execute([
            $id,
            $name,
            $slug,
            max(0, (int)($data['price_monthly_cents'] ?? 0)),
            max(0, (int)($data['price_yearly_cents'] ?? 0)),
            max(0, (int)($data['monthly_credits'] ?? 1000)),
            max(1, (int)($data['max_concurrent_jobs'] ?? 2)),
            $featuresJson,
            $modelsJson,
            max(0, (int)($data['trial_days'] ?? 0)),
            isset($data['is_active']) ? (!empty($data['is_active']) ? 1 : 0) : 1,
            (int)($data['sort_order'] ?? 10)
        ]);
        logAdminAction($pdo, $adminUser, 'plan.save', 'subscription_plan', $id, ['name' => $name, 'slug' => $slug]);
        sendJson(['success' => true, 'id' => $id]);
    }

    if ($method === 'DELETE') {
        $id = trim((string)($_GET['id'] ?? ($data['id'] ?? '')));
        if ($id === '' || $id === 'plan_free') sendJson(['error' => 'Cannot delete default free plan'], 400);
        $pdo->prepare("DELETE FROM subscription_plans WHERE id = ?")->execute([$id]);
        logAdminAction($pdo, $adminUser, 'plan.delete', 'subscription_plan', $id);
        sendJson(['success' => true]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
