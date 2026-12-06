<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('overview');
$pdo = $auth['pdo'];

$range = $_GET['range'] ?? '30d';
$days = 30;
if ($range === '7d') $days = 7;
elseif ($range === '90d') $days = 90;
elseif ($range === 'all') $days = 3650;

$sinceDate = date('Y-m-d 00:00:00', strtotime("-{$days} days"));

try {
    // 1. User metrics
    $uStats = $pdo->query("
        SELECT
            COUNT(*) AS total_users,
            SUM(CASE WHEN LOWER(status) = 'active' THEN 1 ELSE 0 END) AS active_users,
            SUM(CASE WHEN LOWER(status) = 'suspended' THEN 1 ELSE 0 END) AS suspended_users,
            SUM(CASE WHEN COALESCE(last_active_at, created_at) >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS active_24h,
            SUM(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS new_7d,
            SUM(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 ELSE 0 END) AS new_30d,
            COALESCE(SUM(credits), 0) AS total_credits_balance
        FROM users
    ")->fetch() ?: [];

    // 2. Generation runs metrics
    $rStats = $pdo->query("
        SELECT
            COUNT(*) AS total_generations,
            SUM(CASE WHEN LOWER(type) LIKE '%image%' OR LOWER(type) = 'photo' THEN 1 ELSE 0 END) AS image_count,
            SUM(CASE WHEN LOWER(type) LIKE '%video%' OR LOWER(type) = 'cinema' THEN 1 ELSE 0 END) AS video_count,
            SUM(CASE WHEN LOWER(type) LIKE '%audio%' OR LOWER(type) LIKE '%voice%' OR LOWER(type) LIKE '%music%' OR LOWER(type) = 'sfx' THEN 1 ELSE 0 END) AS audio_count,
            SUM(CASE WHEN LOWER(status) IN ('failed', 'error') THEN 1 ELSE 0 END) AS failed_count,
            SUM(CASE WHEN LOWER(status) IN ('queued', 'processing', 'running') THEN 1 ELSE 0 END) AS pending_count,
            COALESCE(SUM(cost), 0) AS total_credits_consumed
        FROM runs
    ")->fetch() ?: [];

    // 3. Finance / Revenue metrics
    $fStats = $pdo->query("
        SELECT
            COUNT(*) AS total_transactions,
            COALESCE(SUM(CASE WHEN LOWER(status) = 'completed' AND tx_type != 'refund' THEN amount_cents ELSE 0 END), 0) AS revenue_cents,
            COALESCE(SUM(CASE WHEN LOWER(status) = 'completed' AND tx_type = 'refund' THEN amount_cents ELSE 0 END), 0) AS refunded_cents
        FROM transactions
    ")->fetch() ?: [];

    // 4. Provider health
    $providers = $pdo->query("
        SELECT id, name, slug, provider_type, is_enabled, health_status, last_latency_ms, total_requests, total_errors, last_checked_at
        FROM ai_providers
        ORDER BY priority ASC
    ")->fetchAll();

    // 5. Storage & DB size
    $dbStats = $pdo->query("
        SELECT
            COALESCE(SUM(data_length + index_length), 0) AS bytes_total,
            COALESCE(SUM(table_rows), 0) AS rows_total,
            COUNT(*) AS tables_count
        FROM information_schema.tables
        WHERE table_schema = DATABASE()
    ")->fetch() ?: [];

    // 6. Time-series (Users & Generations & Revenue per day)
    $seriesStmt = $pdo->prepare("
        SELECT DATE(created_at) AS day, COUNT(*) AS runs, COALESCE(SUM(cost), 0) AS credits,
               SUM(CASE WHEN LOWER(status) IN ('failed', 'error') THEN 1 ELSE 0 END) AS failed
        FROM runs
        WHERE created_at >= ?
        GROUP BY DATE(created_at)
        ORDER BY day ASC
    ");
    $seriesStmt->execute([$sinceDate]);
    $runsSeries = $seriesStmt->fetchAll();

    $uSeriesStmt = $pdo->prepare("
        SELECT DATE(created_at) AS day, COUNT(*) AS signups
        FROM users
        WHERE created_at >= ?
        GROUP BY DATE(created_at)
        ORDER BY day ASC
    ");
    $uSeriesStmt->execute([$sinceDate]);
    $usersSeries = $uSeriesStmt->fetchAll();

    $txSeriesStmt = $pdo->prepare("
        SELECT DATE(created_at) AS day, COALESCE(SUM(amount_cents), 0) AS revenue_cents
        FROM transactions
        WHERE created_at >= ? AND LOWER(status) = 'completed' AND tx_type != 'refund'
        GROUP BY DATE(created_at)
        ORDER BY day ASC
    ");
    $txSeriesStmt->execute([$sinceDate]);
    $txSeries = $txSeriesStmt->fetchAll();

    // Merge into sorted timeline map
    $timelineMap = [];
    foreach ($runsSeries as $row) {
        $d = $row['day'];
        $timelineMap[$d] = [
            'date' => $d,
            'generations' => (int)$row['runs'],
            'credits' => (int)$row['credits'],
            'failed' => (int)$row['failed'],
            'signups' => 0,
            'revenue' => 0
        ];
    }
    foreach ($usersSeries as $row) {
        $d = $row['day'];
        if (!isset($timelineMap[$d])) {
            $timelineMap[$d] = ['date' => $d, 'generations' => 0, 'credits' => 0, 'failed' => 0, 'signups' => 0, 'revenue' => 0];
        }
        $timelineMap[$d]['signups'] = (int)$row['signups'];
    }
    foreach ($txSeries as $row) {
        $d = $row['day'];
        if (!isset($timelineMap[$d])) {
            $timelineMap[$d] = ['date' => $d, 'generations' => 0, 'credits' => 0, 'failed' => 0, 'signups' => 0, 'revenue' => 0];
        }
        $timelineMap[$d]['revenue'] = round(((int)$row['revenue_cents']) / 100, 2);
    }
    ksort($timelineMap);

    // 7. Geographic user distribution (real DB rows)
    $geoRows = $pdo->query("
        SELECT
            COALESCE(NULLIF(country_code, ''), 'UN') AS country_code,
            COALESCE(NULLIF(country, ''), COALESCE(NULLIF(country_code, ''), 'Unspecified')) AS country,
            COUNT(*) AS users_count,
            AVG(latitude) AS lat,
            AVG(longitude) AS lng
        FROM users
        GROUP BY COALESCE(NULLIF(country_code, ''), 'UN'), COALESCE(NULLIF(country, ''), COALESCE(NULLIF(country_code, ''), 'Unspecified'))
        ORDER BY users_count DESC
        LIMIT 50
    ")->fetchAll();

    // 8. Real-time operational activity feed (latest runs + admin logs + signups)
    $recentRuns = $pdo->query("
        SELECT r.id, 'generation' AS feed_type, r.type AS sub_type, r.model, r.status, r.cost, r.created_at, u.name AS actor_name, u.email AS actor_email
        FROM runs r
        LEFT JOIN users u ON r.user_id = u.id
        ORDER BY r.created_at DESC
        LIMIT 12
    ")->fetchAll();

    $recentAdmin = $pdo->query("
        SELECT id, 'admin' AS feed_type, action AS sub_type, target_type AS model, 'logged' AS status, 0 AS cost, created_at, admin_email AS actor_name, admin_email AS actor_email
        FROM admin_activity_logs
        ORDER BY created_at DESC
        LIMIT 12
    ")->fetchAll();

    $activityFeed = array_merge($recentRuns, $recentAdmin);
    usort($activityFeed, function ($a, $b) {
        return strtotime((string)$b['created_at']) <=> strtotime((string)$a['created_at']);
    });
    $activityFeed = array_slice($activityFeed, 0, 15);

    // 9. Counts for badges (pending reports, open tickets, elements, projects)
    $openTickets = (int)($pdo->query("SELECT COUNT(*) FROM support_tickets WHERE status IN ('open', 'in_progress')")->fetchColumn() ?: 0);
    $pendingReports = (int)($pdo->query("SELECT COUNT(*) FROM content_reports WHERE status = 'pending'")->fetchColumn() ?: 0);

    $totalGen = (int)($rStats['total_generations'] ?? 0);
    $failedGen = (int)($rStats['failed_count'] ?? 0);
    $errorRate = $totalGen > 0 ? round(($failedGen / $totalGen) * 100, 2) : 0.0;

    sendJson([
        'kpis' => [
            'total_users' => (int)($uStats['total_users'] ?? 0),
            'active_users' => (int)($uStats['active_users'] ?? 0),
            'suspended_users' => (int)($uStats['suspended_users'] ?? 0),
            'active_24h' => (int)($uStats['active_24h'] ?? 0),
            'new_7d' => (int)($uStats['new_7d'] ?? 0),
            'new_30d' => (int)($uStats['new_30d'] ?? 0),
            'total_credits_balance' => (int)($uStats['total_credits_balance'] ?? 0),
            'total_generations' => $totalGen,
            'image_generations' => (int)($rStats['image_count'] ?? 0),
            'video_generations' => (int)($rStats['video_count'] ?? 0),
            'audio_generations' => (int)($rStats['audio_count'] ?? 0),
            'failed_jobs' => $failedGen,
            'pending_jobs' => (int)($rStats['pending_count'] ?? 0),
            'error_rate' => $errorRate,
            'credits_consumed' => (int)($rStats['total_credits_consumed'] ?? 0),
            'total_transactions' => (int)($fStats['total_transactions'] ?? 0),
            'revenue_usd' => round(((int)($fStats['revenue_cents'] ?? 0)) / 100, 2),
            'refunded_usd' => round(((int)($fStats['refunded_cents'] ?? 0)) / 100, 2),
            'storage_mb' => round(((int)($dbStats['bytes_total'] ?? 0)) / (1024 * 1024), 2),
            'db_tables' => (int)($dbStats['tables_count'] ?? 0),
            'open_tickets' => $openTickets,
            'pending_reports' => $pendingReports,
        ],
        'providers' => $providers,
        'timeseries' => array_values($timelineMap),
        'geo' => $geoRows,
        'activity_feed' => $activityFeed,
        'range' => $range,
        'db_host' => '102.203.116.13',
        'generated_at' => date('c'),
    ]);
} catch (Throwable $e) {
    sendJson(['success' => false, 'error' => 'Failed to load command center overview: ' . $e->getMessage()], 500);
}
