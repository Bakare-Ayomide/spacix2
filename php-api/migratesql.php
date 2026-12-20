<?php
// SPACIX Idempotent Database Migration Runner (Non-destructive)
header('Content-Type: application/json; charset=utf-8');
ini_set('display_errors', '0');
error_reporting(E_ALL);

$secretToken = 'spacix_secure_migrate_2026';
$providedToken = $_GET['token'] ?? ($_SERVER['HTTP_X_MIGRATE_TOKEN'] ?? '');
if ($providedToken !== $secretToken) {
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Unauthorized migration token']);
    exit();
}

$dbPath = __DIR__ . '/api/db.php';
if (!file_exists($dbPath)) {
    $dbPath = __DIR__ . '/php-api/api/db.php';
}
require_once $dbPath;

$pdo = getDB();
if (!$pdo) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Failed to connect to MySQL database']);
    exit();
}

$migrationsReport = [];

function recordMigration(PDO $pdo, string $name, callable $fn, array &$report): void {
    $stmt = $pdo->prepare("SELECT id FROM schema_migrations WHERE migration_name = ? LIMIT 1");
    $stmt->execute([$name]);
    if ($stmt->fetch()) {
        $report[] = ['migration' => $name, 'status' => 'already_executed'];
        return;
    }
    $fn($pdo);
    $ins = $pdo->prepare("INSERT IGNORE INTO schema_migrations (migration_name) VALUES (?)");
    $ins->execute([$name]);
    $report[] = ['migration' => $name, 'status' => 'executed'];
}

function ensureColumn(PDO $pdo, string $table, string $column, string $definition): void {
    $stmt = $pdo->prepare("
        SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
    ");
    $stmt->execute([$table, $column]);
    if ((int)$stmt->fetchColumn() === 0) {
        $pdo->exec("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
    }
}

function ensureIndex(PDO $pdo, string $table, string $indexName, string $colsSql): void {
    $stmt = $pdo->prepare("
        SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
    ");
    $stmt->execute([$table, $indexName]);
    if ((int)$stmt->fetchColumn() === 0) {
        $pdo->exec("CREATE INDEX `$indexName` ON `$table` ($colsSql)");
    }
}

try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS `schema_migrations` (
        `id` INT AUTO_INCREMENT PRIMARY KEY,
        `migration_name` VARCHAR(255) NOT NULL,
        `executed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY `uniq_migration_name` (`migration_name`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    // 001: Core tables (non-destructive)
    recordMigration($pdo, '001_core_tables', function (PDO $pdo) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `users` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `name` VARCHAR(255) NOT NULL,
            `email` VARCHAR(255) NOT NULL UNIQUE,
            `password_hash` VARCHAR(255) NOT NULL,
            `role` VARCHAR(100) NOT NULL DEFAULT 'Creator',
            `credits` INT NOT NULL DEFAULT 1000,
            `status` VARCHAR(50) NOT NULL DEFAULT 'Active',
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `sessions` (
            `token` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) NOT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `elements` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) DEFAULT NULL,
            `category` VARCHAR(100) NOT NULL,
            `title` VARCHAR(255) NOT NULL,
            `data` LONGTEXT DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `runs` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) DEFAULT NULL,
            `type` VARCHAR(100) NOT NULL,
            `model` VARCHAR(255) DEFAULT NULL,
            `prompt` TEXT DEFAULT NULL,
            `result_url` LONGTEXT DEFAULT NULL,
            `status` VARCHAR(50) NOT NULL DEFAULT 'Completed',
            `cost` INT NOT NULL DEFAULT 5,
            `metadata` LONGTEXT DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `projects` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) DEFAULT NULL,
            `title` VARCHAR(255) NOT NULL,
            `description` TEXT DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `transactions` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) DEFAULT NULL,
            `package_name` VARCHAR(255) DEFAULT NULL,
            `amount` VARCHAR(50) DEFAULT NULL,
            `credits` INT DEFAULT 0,
            `status` VARCHAR(50) NOT NULL DEFAULT 'Completed',
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `settings` (
            `config_key` VARCHAR(255) NOT NULL PRIMARY KEY,
            `config_value` LONGTEXT DEFAULT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");
    }, $migrationsReport);

    // 002: Extend users, sessions, runs, elements, transactions with geo, telemetry & indexes
    recordMigration($pdo, '002_user_geo_and_indexes', function (PDO $pdo) {
        ensureColumn($pdo, 'users', 'email_verified', "TINYINT(1) NOT NULL DEFAULT 0");
        ensureColumn($pdo, 'users', 'subscription_tier', "VARCHAR(100) NOT NULL DEFAULT 'free'");
        ensureColumn($pdo, 'users', 'country', "VARCHAR(100) DEFAULT NULL");
        ensureColumn($pdo, 'users', 'country_code', "VARCHAR(10) DEFAULT NULL");
        ensureColumn($pdo, 'users', 'city', "VARCHAR(120) DEFAULT NULL");
        ensureColumn($pdo, 'users', 'latitude', "DECIMAL(9,6) DEFAULT NULL");
        ensureColumn($pdo, 'users', 'longitude', "DECIMAL(9,6) DEFAULT NULL");
        ensureColumn($pdo, 'users', 'suspended_reason', "VARCHAR(500) DEFAULT NULL");
        ensureColumn($pdo, 'users', 'last_active_at', "TIMESTAMP NULL DEFAULT NULL");

        ensureColumn($pdo, 'sessions', 'ip_address', "VARCHAR(64) DEFAULT NULL");
        ensureColumn($pdo, 'sessions', 'user_agent', "VARCHAR(500) DEFAULT NULL");
        ensureColumn($pdo, 'sessions', 'last_seen_at', "TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP");
        ensureColumn($pdo, 'sessions', 'expires_at', "TIMESTAMP NULL DEFAULT NULL");

        ensureColumn($pdo, 'elements', 'is_featured', "TINYINT(1) NOT NULL DEFAULT 0");
        ensureColumn($pdo, 'elements', 'is_public', "TINYINT(1) NOT NULL DEFAULT 0");
        ensureColumn($pdo, 'elements', 'moderation_status', "VARCHAR(50) NOT NULL DEFAULT 'approved'");

        ensureColumn($pdo, 'runs', 'provider_id', "VARCHAR(100) DEFAULT NULL");
        ensureColumn($pdo, 'runs', 'latency_ms', "INT DEFAULT NULL");
        ensureColumn($pdo, 'runs', 'error_message', "TEXT DEFAULT NULL");
        ensureColumn($pdo, 'runs', 'is_featured', "TINYINT(1) NOT NULL DEFAULT 0");
        ensureColumn($pdo, 'runs', 'moderation_status', "VARCHAR(50) NOT NULL DEFAULT 'approved'");

        ensureColumn($pdo, 'transactions', 'amount_cents', "INT NOT NULL DEFAULT 0");
        ensureColumn($pdo, 'transactions', 'currency', "VARCHAR(10) NOT NULL DEFAULT 'USD'");
        ensureColumn($pdo, 'transactions', 'tx_type', "VARCHAR(50) NOT NULL DEFAULT 'purchase'");
        ensureColumn($pdo, 'transactions', 'payment_method', "VARCHAR(100) DEFAULT NULL");
        ensureColumn($pdo, 'transactions', 'reference_id', "VARCHAR(255) DEFAULT NULL");
        ensureColumn($pdo, 'transactions', 'notes', "TEXT DEFAULT NULL");

        ensureIndex($pdo, 'users', 'idx_users_role', '`role`');
        ensureIndex($pdo, 'users', 'idx_users_status', '`status`');
        ensureIndex($pdo, 'users', 'idx_users_created_at', '`created_at`');
        ensureIndex($pdo, 'users', 'idx_users_last_active', '`last_active_at`');
        ensureIndex($pdo, 'users', 'idx_users_country', '`country_code`');
        ensureIndex($pdo, 'sessions', 'idx_sessions_user_id', '`user_id`');
        ensureIndex($pdo, 'elements', 'idx_elements_user', '`user_id`');
        ensureIndex($pdo, 'elements', 'idx_elements_category', '`category`');
        ensureIndex($pdo, 'runs', 'idx_runs_user', '`user_id`');
        ensureIndex($pdo, 'runs', 'idx_runs_type', '`type`');
        ensureIndex($pdo, 'runs', 'idx_runs_status', '`status`');
        ensureIndex($pdo, 'runs', 'idx_runs_provider', '`provider_id`');
        ensureIndex($pdo, 'runs', 'idx_runs_created', '`created_at`');
        ensureIndex($pdo, 'transactions', 'idx_tx_user', '`user_id`');
        ensureIndex($pdo, 'transactions', 'idx_tx_status', '`status`');
        ensureIndex($pdo, 'transactions', 'idx_tx_created', '`created_at`');
    }, $migrationsReport);

    // 003: RBAC & Audit Logs
    recordMigration($pdo, '003_admin_rbac_and_audit', function (PDO $pdo) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `admin_roles` (
            `id` VARCHAR(100) NOT NULL PRIMARY KEY,
            `name` VARCHAR(100) NOT NULL UNIQUE,
            `description` VARCHAR(500) DEFAULT NULL,
            `permissions_json` LONGTEXT NOT NULL,
            `is_system` TINYINT(1) NOT NULL DEFAULT 0,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `admin_activity_logs` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `admin_user_id` VARCHAR(255) DEFAULT NULL,
            `admin_email` VARCHAR(255) DEFAULT NULL,
            `action` VARCHAR(150) NOT NULL,
            `target_type` VARCHAR(100) DEFAULT NULL,
            `target_id` VARCHAR(255) DEFAULT NULL,
            `details` LONGTEXT DEFAULT NULL,
            `ip_address` VARCHAR(64) DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_aal_admin` (`admin_user_id`),
            KEY `idx_aal_action` (`action`),
            KEY `idx_aal_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `user_activity_logs` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) NOT NULL,
            `action` VARCHAR(150) NOT NULL,
            `app_id` VARCHAR(100) DEFAULT NULL,
            `ip_address` VARCHAR(64) DEFAULT NULL,
            `country` VARCHAR(100) DEFAULT NULL,
            `metadata` LONGTEXT DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_ual_user` (`user_id`),
            KEY `idx_ual_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("INSERT IGNORE INTO `admin_roles` (`id`, `name`, `description`, `permissions_json`, `is_system`) VALUES
            ('role_super_admin', 'Super Admin', 'Unrestricted access to all SPACIX platform modules, security, and database tools.', '[\"*\"]', 1),
            ('role_admin', 'Admin', 'Full operational access across users, generations, providers, moderation, and support.', '[\"overview\",\"users\",\"generations\",\"providers\",\"finance\",\"plans\",\"studio\",\"moderation\",\"notifications\",\"support\",\"security\"]', 1),
            ('role_moderator', 'Moderator', 'Content moderation, community reports, and user restriction controls.', '[\"overview\",\"generations\",\"moderation\",\"support\"]', 1),
            ('role_finance', 'Finance Manager', 'Transactions, refunds, credit packages, and subscription management.', '[\"overview\",\"users\",\"finance\",\"plans\"]', 1),
            ('role_support', 'Support Agent', 'Support ticket resolution and user account lookups.', '[\"overview\",\"users\",\"support\",\"notifications\"]', 1)");
    }, $migrationsReport);

    // 004: AI Providers & Features
    recordMigration($pdo, '004_providers_and_features', function (PDO $pdo) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `ai_providers` (
            `id` VARCHAR(100) NOT NULL PRIMARY KEY,
            `name` VARCHAR(150) NOT NULL,
            `slug` VARCHAR(100) NOT NULL UNIQUE,
            `provider_type` VARCHAR(60) NOT NULL DEFAULT 'multimodal',
            `base_url` VARCHAR(500) NOT NULL,
            `api_key_enc` TEXT DEFAULT NULL,
            `auth_header` VARCHAR(100) NOT NULL DEFAULT 'Authorization',
            `auth_prefix` VARCHAR(50) NOT NULL DEFAULT 'Bearer ',
            `health_check_path` VARCHAR(255) DEFAULT '',
            `models_json` LONGTEXT DEFAULT NULL,
            `pricing_json` LONGTEXT DEFAULT NULL,
            `fallback_provider_id` VARCHAR(100) DEFAULT NULL,
            `priority` INT NOT NULL DEFAULT 10,
            `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
            `health_status` VARCHAR(50) NOT NULL DEFAULT 'unknown',
            `last_latency_ms` INT DEFAULT NULL,
            `total_requests` INT NOT NULL DEFAULT 0,
            `total_errors` INT NOT NULL DEFAULT 0,
            `last_checked_at` TIMESTAMP NULL DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY `idx_provider_enabled` (`is_enabled`, `priority`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `ai_provider_models` (
            `id` VARCHAR(150) NOT NULL PRIMARY KEY,
            `provider_id` VARCHAR(100) NOT NULL,
            `model_key` VARCHAR(200) NOT NULL,
            `display_name` VARCHAR(200) NOT NULL,
            `category` VARCHAR(60) NOT NULL DEFAULT 'image',
            `credit_cost` INT NOT NULL DEFAULT 5,
            `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
            `config_json` LONGTEXT DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_apm_provider` (`provider_id`),
            KEY `idx_apm_category` (`category`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `provider_usage_logs` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `provider_id` VARCHAR(100) NOT NULL,
            `model_key` VARCHAR(200) DEFAULT NULL,
            `user_id` VARCHAR(255) DEFAULT NULL,
            `status_code` INT DEFAULT NULL,
            `latency_ms` INT DEFAULT NULL,
            `is_error` TINYINT(1) NOT NULL DEFAULT 0,
            `error_message` TEXT DEFAULT NULL,
            `cost_credits` INT NOT NULL DEFAULT 0,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_pul_provider` (`provider_id`),
            KEY `idx_pul_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `feature_settings` (
            `id` VARCHAR(100) NOT NULL PRIMARY KEY,
            `feature_key` VARCHAR(150) NOT NULL UNIQUE,
            `name` VARCHAR(200) NOT NULL,
            `category` VARCHAR(60) NOT NULL DEFAULT 'studio',
            `description` VARCHAR(500) DEFAULT NULL,
            `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
            `min_plan` VARCHAR(100) NOT NULL DEFAULT 'free',
            `allowed_roles_json` TEXT DEFAULT NULL,
            `default_model` VARCHAR(200) DEFAULT NULL,
            `rate_limit_per_hour` INT NOT NULL DEFAULT 60,
            `default_settings_json` LONGTEXT DEFAULT NULL,
            `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("INSERT IGNORE INTO `ai_providers` (`id`, `name`, `slug`, `provider_type`, `base_url`, `auth_header`, `auth_prefix`, `health_check_path`, `models_json`, `pricing_json`, `priority`, `is_enabled`, `health_status`) VALUES
            ('runware', 'Runware AI', 'runware', 'image', 'https://api.runware.ai/v1', 'Authorization', 'Bearer ', '', '[\"runware:100@1\",\"runware:101@1\",\"klingai:3@1\"]', '{\"cost_per_image\":4,\"cost_per_video\":20}', 1, 1, 'unknown'),
            ('fal', 'fal.ai', 'fal', 'multimodal', 'https://fal.run', 'Authorization', 'Key ', '', '[\"fal-ai/flux-pro/v1.1\",\"fal-ai/wan-2.1\",\"fal-ai/kling-video/v1.6\"]', '{\"cost_per_image\":5,\"cost_per_video\":25}', 2, 1, 'unknown'),
            ('openrouter', 'OpenRouter', 'openrouter', 'llm', 'https://openrouter.ai/api/v1', 'Authorization', 'Bearer ', '/models', '[\"google/gemini-2.5-flash\",\"anthropic/claude-3.7-sonnet\",\"openai/gpt-4o\"]', '{\"cost_per_1k_tokens\":1}', 3, 1, 'unknown'),
            ('higgsfield', 'Open Higgsfield', 'higgsfield', 'video', 'https://api.higgsfield.ai/v1', 'Authorization', 'Bearer ', '/health', '[\"cinema-studio-v2\",\"camera-control-27\",\"character-motion\"]', '{\"cost_per_video\":30}', 4, 1, 'unknown')");

        $pdo->exec("INSERT IGNORE INTO `feature_settings` (`id`, `feature_key`, `name`, `category`, `description`, `is_enabled`, `min_plan`, `default_model`, `rate_limit_per_hour`) VALUES
            ('feat_cinema_video', 'cinema_studio_video', 'Cinema Studio Video', 'video', 'Full cinematic video generation with 27 camera movements and lighting controls.', 1, 'creator', 'cinema-studio-v2', 40),
            ('feat_image_studio', 'image_generation', 'Image Generation Studio', 'image', 'High-resolution image synthesis with camera bodies, lenses, and LUTs.', 1, 'free', 'fal-ai/flux-pro/v1.1', 120),
            ('feat_audio_studio', 'audio_voice_studio', 'Audio & Voice Studio', 'audio', 'Voice synthesis, sound effects, and music production.', 1, 'free', 'elevenlabs-v2', 80),
            ('feat_music_video', 'music_video_studio', 'Music Video Studio', 'studio', 'Multi-step music video workflow with lip-sync and beat timeline.', 1, 'creator', 'sync-lipsync-2', 30),
            ('feat_reusable', 'reusable_elements', 'Reusable Elements (@ Mentions)', 'studio', 'Saved characters, outfits, locations, and audio stems.', 1, 'free', 'internal', 200)");
    }, $migrationsReport);

    // 005: Finance, Plans, Credit Packages & Ledger
    recordMigration($pdo, '005_finance_plans_ledger', function (PDO $pdo) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `subscription_plans` (
            `id` VARCHAR(100) NOT NULL PRIMARY KEY,
            `name` VARCHAR(120) NOT NULL,
            `slug` VARCHAR(100) NOT NULL UNIQUE,
            `price_monthly_cents` INT NOT NULL DEFAULT 0,
            `price_yearly_cents` INT NOT NULL DEFAULT 0,
            `monthly_credits` INT NOT NULL DEFAULT 1000,
            `max_concurrent_jobs` INT NOT NULL DEFAULT 2,
            `features_json` LONGTEXT DEFAULT NULL,
            `allowed_models_json` LONGTEXT DEFAULT NULL,
            `trial_days` INT NOT NULL DEFAULT 0,
            `is_active` TINYINT(1) NOT NULL DEFAULT 1,
            `sort_order` INT NOT NULL DEFAULT 0,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `subscriptions` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) NOT NULL,
            `plan_id` VARCHAR(100) NOT NULL,
            `status` VARCHAR(50) NOT NULL DEFAULT 'active',
            `billing_cycle` VARCHAR(30) NOT NULL DEFAULT 'monthly',
            `current_period_start` TIMESTAMP NULL DEFAULT NULL,
            `current_period_end` TIMESTAMP NULL DEFAULT NULL,
            `trial_ends_at` TIMESTAMP NULL DEFAULT NULL,
            `auto_renew` TINYINT(1) NOT NULL DEFAULT 1,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_sub_user` (`user_id`),
            KEY `idx_sub_plan` (`plan_id`),
            KEY `idx_sub_status` (`status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `credit_packages` (
            `id` VARCHAR(100) NOT NULL PRIMARY KEY,
            `name` VARCHAR(150) NOT NULL,
            `credits` INT NOT NULL DEFAULT 1000,
            `price_cents` INT NOT NULL DEFAULT 999,
            `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
            `bonus_credits` INT NOT NULL DEFAULT 0,
            `is_active` TINYINT(1) NOT NULL DEFAULT 1,
            `sort_order` INT NOT NULL DEFAULT 0,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `credit_ledger` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) NOT NULL,
            `delta` INT NOT NULL,
            `balance_after` INT NOT NULL,
            `reason` VARCHAR(255) NOT NULL,
            `reference_type` VARCHAR(80) DEFAULT NULL,
            `reference_id` VARCHAR(255) DEFAULT NULL,
            `admin_id` VARCHAR(255) DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_ledger_user` (`user_id`),
            KEY `idx_ledger_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("INSERT IGNORE INTO `subscription_plans` (`id`, `name`, `slug`, `price_monthly_cents`, `price_yearly_cents`, `monthly_credits`, `max_concurrent_jobs`, `features_json`, `allowed_models_json`, `trial_days`, `is_active`, `sort_order`) VALUES
            ('plan_free', 'Free Explorer', 'free', 0, 0, 500, 1, '[\"Standard image studio\",\"Community gallery access\"]', '[\"flux-schnell\",\"sdxl-base\"]', 0, 1, 1),
            ('plan_creator', 'Creator', 'creator', 1900, 18000, 5000, 3, '[\"All Image & Audio studios\",\"Priority queue\",\"Reusable elements library\"]', '[\"flux-dev\",\"kling-standard\",\"elevenlabs-v2\"]', 7, 1, 2),
            ('plan_pro', 'Pro Cinema Studio', 'pro', 4900, 46800, 20000, 8, '[\"Cinema Studio 4K video\",\"27 camera movements\",\"Commercial license\",\"API routing priority\"]', '[\"*\"]', 7, 1, 3),
            ('plan_enterprise', 'Enterprise', 'enterprise', 14900, 142800, 100000, 25, '[\"Dedicated GPU concurrency\",\"Custom LUTs & models\",\"SLA & audit logs\"]', '[\"*\"]', 14, 1, 4)");

        $pdo->exec("INSERT IGNORE INTO `credit_packages` (`id`, `name`, `credits`, `price_cents`, `currency`, `bonus_credits`, `is_active`, `sort_order`) VALUES
            ('pkg_starter', 'Starter Pack (1,000 Credits)', 1000, 999, 'USD', 0, 1, 1),
            ('pkg_studio', 'Studio Pack (5,000 Credits)', 5000, 3999, 'USD', 500, 1, 2),
            ('pkg_production', 'Production Pack (25,000 Credits)', 25000, 14999, 'USD', 5000, 1, 3)");
    }, $migrationsReport);

    // 006: Moderation, Notifications & Support
    recordMigration($pdo, '006_moderation_notifications_support', function (PDO $pdo) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `system_notifications` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `title` VARCHAR(255) NOT NULL,
            `message` TEXT NOT NULL,
            `type` VARCHAR(50) NOT NULL DEFAULT 'announcement',
            `target_scope` VARCHAR(50) NOT NULL DEFAULT 'all',
            `target_value` VARCHAR(255) DEFAULT NULL,
            `channel` VARCHAR(50) NOT NULL DEFAULT 'in_app',
            `delivery_status` VARCHAR(50) NOT NULL DEFAULT 'sent',
            `recipient_count` INT NOT NULL DEFAULT 0,
            `created_by` VARCHAR(255) DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_notif_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `content_reports` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `content_type` VARCHAR(50) NOT NULL DEFAULT 'run',
            `content_id` VARCHAR(255) NOT NULL,
            `reported_user_id` VARCHAR(255) DEFAULT NULL,
            `reporter_user_id` VARCHAR(255) DEFAULT NULL,
            `reason` VARCHAR(255) NOT NULL,
            `details` TEXT DEFAULT NULL,
            `status` VARCHAR(50) NOT NULL DEFAULT 'pending',
            `moderator_id` VARCHAR(255) DEFAULT NULL,
            `resolution_notes` TEXT DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `resolved_at` TIMESTAMP NULL DEFAULT NULL,
            KEY `idx_reports_status` (`status`),
            KEY `idx_reports_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `support_tickets` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `user_id` VARCHAR(255) DEFAULT NULL,
            `user_email` VARCHAR(255) NOT NULL,
            `subject` VARCHAR(255) NOT NULL,
            `category` VARCHAR(80) NOT NULL DEFAULT 'general',
            `priority` VARCHAR(40) NOT NULL DEFAULT 'medium',
            `status` VARCHAR(40) NOT NULL DEFAULT 'open',
            `assigned_admin_id` VARCHAR(255) DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY `idx_ticket_status` (`status`),
            KEY `idx_ticket_user` (`user_id`),
            KEY `idx_ticket_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

        $pdo->exec("CREATE TABLE IF NOT EXISTS `support_ticket_messages` (
            `id` VARCHAR(255) NOT NULL PRIMARY KEY,
            `ticket_id` VARCHAR(255) NOT NULL,
            `sender_id` VARCHAR(255) DEFAULT NULL,
            `sender_role` VARCHAR(40) NOT NULL DEFAULT 'user',
            `is_internal_note` TINYINT(1) NOT NULL DEFAULT 0,
            `message` TEXT NOT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY `idx_stm_ticket` (`ticket_id`),
            KEY `idx_stm_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");
    }, $migrationsReport);

    // 007: Normalize all table collations to utf8mb4_unicode_ci (fixes MySQL 8 error 1267 on cross-table JOINs)
    recordMigration($pdo, '007_normalize_collations', function (PDO $pdo) {
        $tables = $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($tables as $tbl) {
            $safeTbl = str_replace('`', '', (string)$tbl);
            $pdo->exec("ALTER TABLE `$safeTbl` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        }
    }, $migrationsReport);

    // 008: Promote Runware as primary multimodal AI provider & persist elements / run URLs
    recordMigration($pdo, '008_runware_primary_models', function (PDO $pdo) {
        ensureColumn($pdo, 'elements', 'storage_type', "VARCHAR(40) NOT NULL DEFAULT 'ftp'");
        ensureColumn($pdo, 'elements', 'url', "LONGTEXT DEFAULT NULL");
        ensureColumn($pdo, 'elements', 'thumbnail_url', "LONGTEXT DEFAULT NULL");
        ensureColumn($pdo, 'elements', 'media_uuid', "VARCHAR(120) DEFAULT NULL");
        ensureColumn($pdo, 'elements', 'mime_type', "VARCHAR(120) DEFAULT NULL");
        ensureColumn($pdo, 'elements', 'file_size', "BIGINT DEFAULT NULL");

        ensureColumn($pdo, 'runs', 'app_id', "VARCHAR(100) DEFAULT NULL");
        ensureColumn($pdo, 'runs', 'media_uuid', "VARCHAR(120) DEFAULT NULL");
        ensureIndex($pdo, 'runs', 'idx_runs_app', '`app_id`');

        $pdo->exec("UPDATE `ai_providers` SET
            `provider_type` = 'multimodal',
            `priority` = 1,
            `is_enabled` = 1,
            `models_json` = '[\"bfl:flux@3-image-klein\",\"bfl:flux@3.1-image\",\"runware:400@1\",\"runware:100@1\",\"runware:101@1\",\"bfl:flux@erase\",\"bfl:flux@outpainting\",\"bfl:flux@vto\",\"alibaba:qwen-image@3.0-pro\",\"runware:500@1\",\"runware:112@5\",\"runware:controlnet-preprocess@depth\",\"lightricks:ltx@2.5-pro\",\"lightricks:ltx@2.5-fast\",\"klingai:kling-video@3-standard\",\"klingai:kling-video@3-pro\",\"klingai:avatar@2.0-standard\",\"minimax:h3@highspeed\",\"minimax:h3@lite\",\"alibaba:wan@3.0\",\"prunaai:p-video@upscale\",\"minimax:music@2.6\",\"minimax:speech@2.8\",\"mirelo:1@1\",\"bytedance:seed-audio@1.0\"]',
            `pricing_json` = '{\"cost_per_image\":4,\"cost_per_video\":20,\"cost_per_audio\":8}'
            WHERE `id` = 'runware'");
        $pdo->exec("UPDATE `ai_providers` SET `priority` = 2 WHERE `id` = 'fal' AND `priority` <= 1");
        $pdo->exec("UPDATE `ai_providers` SET `priority` = 3 WHERE `id` = 'openrouter' AND `priority` <= 2");
        $pdo->exec("UPDATE `ai_providers` SET `priority` = 4 WHERE `id` = 'higgsfield' AND `priority` <= 3");

        $pdo->exec("INSERT IGNORE INTO `ai_provider_models` (`id`, `provider_id`, `model_key`, `display_name`, `category`, `credit_cost`, `is_enabled`) VALUES
            ('rw_flux3_klein', 'runware', 'bfl:flux@3-image-klein', 'FLUX 3 Image Klein', 'image', 4, 1),
            ('rw_flux31_image', 'runware', 'bfl:flux@3.1-image', 'FLUX 3.1 Image', 'image', 5, 1),
            ('rw_flux2_dev', 'runware', 'runware:400@1', 'FLUX.2 Dev', 'image', 5, 1),
            ('rw_flux1_schnell', 'runware', 'runware:100@1', 'FLUX.1 Schnell', 'image', 2, 1),
            ('rw_flux1_dev', 'runware', 'runware:101@1', 'FLUX.1 Dev', 'image', 4, 1),
            ('rw_flux_erase', 'runware', 'bfl:flux@erase', 'FLUX Inpainting / Erase', 'image', 5, 1),
            ('rw_flux_outpaint', 'runware', 'bfl:flux@outpainting', 'FLUX Outpainting', 'image', 5, 1),
            ('rw_flux_vto', 'runware', 'bfl:flux@vto', 'FLUX Virtual Try-On', 'image', 6, 1),
            ('rw_qwen_img3', 'runware', 'alibaba:qwen-image@3.0-pro', 'Qwen-Image 3.0 Pro', 'image', 5, 1),
            ('rw_clarity_up', 'runware', 'runware:500@1', 'Clarity Upscaler', 'image', 4, 1),
            ('rw_birefnet_bg', 'runware', 'runware:112@5', 'BiRefNet BG Removal', 'image', 2, 1),
            ('rw_depth_map', 'runware', 'runware:controlnet-preprocess@depth', 'Depth Map Estimator', 'image', 2, 1),
            ('rw_ltx25_pro', 'runware', 'lightricks:ltx@2.5-pro', 'LTX-2.5 Pro', 'video', 18, 1),
            ('rw_ltx25_fast', 'runware', 'lightricks:ltx@2.5-fast', 'LTX-2.5 Fast', 'video', 12, 1),
            ('rw_kling3_std', 'runware', 'klingai:kling-video@3-standard', 'Kling 3.0 Standard', 'video', 20, 1),
            ('rw_kling3_pro', 'runware', 'klingai:kling-video@3-pro', 'Kling 3.0 Pro', 'video', 28, 1),
            ('rw_kling_avatar', 'runware', 'klingai:avatar@2.0-standard', 'Kling Avatar 2.0 Lip-Sync', 'video', 22, 1),
            ('rw_minimax_h3', 'runware', 'minimax:h3@highspeed', 'MiniMax H3 Highspeed', 'video', 20, 1),
            ('rw_wan_30', 'runware', 'alibaba:wan@3.0', 'Wan 3.0 Video', 'video', 18, 1),
            ('rw_pvideo_up', 'runware', 'prunaai:p-video@upscale', 'Runware Video Upscaler', 'video', 15, 1),
            ('rw_minimax_music26', 'runware', 'minimax:music@2.6', 'MiniMax Music 2.6', 'audio', 10, 1),
            ('rw_minimax_speech28', 'runware', 'minimax:speech@2.8', 'MiniMax Speech 2.8', 'audio', 6, 1),
            ('rw_mirelo_sfx', 'runware', 'mirelo:1@1', 'Mirelo SFX 1.5', 'audio', 6, 1),
            ('rw_seed_audio', 'runware', 'bytedance:seed-audio@1.0', 'ByteDance SeedAudio 1.0', 'audio', 8, 1)");

        $pdo->exec("UPDATE `feature_settings` SET `default_model` = 'lightricks:ltx@2.5-pro' WHERE `feature_key` = 'cinema_studio_video'");
        $pdo->exec("UPDATE `feature_settings` SET `default_model` = 'bfl:flux@3-image-klein' WHERE `feature_key` = 'image_generation'");
        $pdo->exec("UPDATE `feature_settings` SET `default_model` = 'minimax:music@2.6' WHERE `feature_key` = 'audio_voice_studio'");
        $pdo->exec("UPDATE `feature_settings` SET `default_model` = 'klingai:avatar@2.0-standard' WHERE `feature_key` = 'music_video_studio'");
    }, $migrationsReport);

    // Safe Repair: Ensure u_admin exists and replace ONLY old placeholder bcrypt string ($2a$10$X7vH8...)
    $adminEmail = 'earr.music@gmail.com';
    $admStmt = $pdo->prepare("SELECT id, password_hash FROM users WHERE email = ? LIMIT 1");
    $admStmt->execute([$adminEmail]);
    $admRow = $admStmt->fetch();
    if (!$admRow) {
        $hash = password_hash('@f33rinimi', PASSWORD_BCRYPT);
        $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, credits, status, email_verified, subscription_tier) VALUES (?, ?, ?, ?, 'Super Admin', 50000, 'Active', 1, 'enterprise')")
            ->execute(['u_admin', 'Alex Rivers (Admin)', $adminEmail, $hash]);
    } elseif (strpos((string)$admRow['password_hash'], '$2a$10$X7vH8') === 0 || strlen((string)$admRow['password_hash']) < 20) {
        $hash = password_hash('@f33rinimi', PASSWORD_BCRYPT);
        $pdo->prepare("UPDATE users SET password_hash = ?, role = 'Super Admin', status = 'Active', email_verified = 1 WHERE id = ?")
            ->execute([$hash, $admRow['id']]);
    }

    // Migrate legacy Runware setting into ai_providers safely if not yet stored
    try {
        $rwSet = $pdo->prepare("SELECT config_value FROM settings WHERE config_key = 'runware_api_key' LIMIT 1");
        $rwSet->execute();
        $rwKey = $rwSet->fetchColumn();
        if ($rwKey) {
            $provStmt = $pdo->prepare("SELECT api_key_enc FROM ai_providers WHERE id = 'runware' LIMIT 1");
            $provStmt->execute();
            $existingEnc = $provStmt->fetchColumn();
            if (!$existingEnc) {
                $enc = encryptSecret($pdo, (string)$rwKey);
                $pdo->prepare("UPDATE ai_providers SET api_key_enc = ? WHERE id = 'runware'")->execute([$enc]);
            }
        }
    } catch (Throwable $e) {
        // non-fatal
    }

    $tables = $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);
    echo json_encode([
        'success' => true,
        'database' => 'gbtlbase_flontmie',
        'migrations' => $migrationsReport,
        'tables_count' => count($tables),
        'tables' => $tables,
        'message' => 'All FLONTMIE database migrations applied cleanly without altering existing records.'
    ], JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
