-- Migration 005: Finance, Subscription Plans, Credit Packages & Credit Ledger
-- Rollback guidance:
--   DROP TABLE IF EXISTS credit_ledger;
--   DROP TABLE IF EXISTS credit_packages;
--   DROP TABLE IF EXISTS subscriptions;
--   DROP TABLE IF EXISTS subscription_plans;

CREATE TABLE IF NOT EXISTS `subscription_plans` (
  `id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `slug` VARCHAR(100) NOT NULL,
  `price_monthly_cents` INT NOT NULL DEFAULT 0,
  `price_yearly_cents` INT NOT NULL DEFAULT 0,
  `monthly_credits` INT NOT NULL DEFAULT 1000,
  `max_concurrent_jobs` INT NOT NULL DEFAULT 2,
  `features_json` LONGTEXT DEFAULT NULL,
  `allowed_models_json` LONGTEXT DEFAULT NULL,
  `trial_days` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_plan_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subscriptions` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) NOT NULL,
  `plan_id` VARCHAR(100) NOT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'active',
  `billing_cycle` VARCHAR(30) NOT NULL DEFAULT 'monthly',
  `current_period_start` TIMESTAMP NULL DEFAULT NULL,
  `current_period_end` TIMESTAMP NULL DEFAULT NULL,
  `trial_ends_at` TIMESTAMP NULL DEFAULT NULL,
  `auto_renew` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sub_user` (`user_id`),
  KEY `idx_sub_plan` (`plan_id`),
  KEY `idx_sub_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `credit_packages` (
  `id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `credits` INT NOT NULL DEFAULT 1000,
  `price_cents` INT NOT NULL DEFAULT 999,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
  `bonus_credits` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `credit_ledger` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) NOT NULL,
  `delta` INT NOT NULL,
  `balance_after` INT NOT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `reference_type` VARCHAR(80) DEFAULT NULL,
  `reference_id` VARCHAR(255) DEFAULT NULL,
  `admin_id` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ledger_user` (`user_id`),
  KEY `idx_ledger_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `subscription_plans` (`id`, `name`, `slug`, `price_monthly_cents`, `price_yearly_cents`, `monthly_credits`, `max_concurrent_jobs`, `features_json`, `allowed_models_json`, `trial_days`, `is_active`, `sort_order`) VALUES
('plan_free', 'Free Explorer', 'free', 0, 0, 500, 1, '["Standard image studio","Community gallery access"]', '["flux-schnell","sdxl-base"]', 0, 1, 1),
('plan_creator', 'Creator', 'creator', 1900, 18000, 5000, 3, '["All Image & Audio studios","Priority queue","Reusable elements library"]', '["flux-dev","kling-standard","elevenlabs-v2"]', 7, 1, 2),
('plan_pro', 'Pro Cinema Studio', 'pro', 4900, 46800, 20000, 8, '["Cinema Studio 4K video","27 camera movements","Commercial license","API routing priority"]', '["*"]', 7, 1, 3),
('plan_enterprise', 'Enterprise', 'enterprise', 14900, 142800, 100000, 25, '["Dedicated GPU concurrency","Custom LUTs & models","SLA & audit logs"]', '["*"]', 14, 1, 4);

INSERT IGNORE INTO `credit_packages` (`id`, `name`, `credits`, `price_cents`, `currency`, `bonus_credits`, `is_active`, `sort_order`) VALUES
('pkg_starter', 'Starter Pack (1,000 Credits)', 1000, 999, 'USD', 0, 1, 1),
('pkg_studio', 'Studio Pack (5,000 Credits)', 5000, 3999, 'USD', 500, 1, 2),
('pkg_production', 'Production Pack (25,000 Credits)', 25000, 14999, 'USD', 5000, 1, 3);
