-- SPACIX Canonical Production Database Schema (MySQL 5.7+ / 8.0+ / MariaDB 10.3+)
-- Database: aixdqvdz_spacix
-- Authoritative schema representing the complete SPACIX platform and Admin Console.

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

-- --------------------------------------------------------
-- 1. Schema Migration Tracking
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `migration_name` VARCHAR(255) NOT NULL,
  `executed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_migration_name` (`migration_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- 2. Users & Sessions
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(255) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` VARCHAR(100) NOT NULL DEFAULT 'Creator',
  `credits` INT NOT NULL DEFAULT 1000,
  `status` VARCHAR(50) NOT NULL DEFAULT 'Active',
  `email_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `subscription_tier` VARCHAR(100) NOT NULL DEFAULT 'free',
  `country` VARCHAR(100) DEFAULT NULL,
  `country_code` VARCHAR(10) DEFAULT NULL,
  `city` VARCHAR(120) DEFAULT NULL,
  `latitude` DECIMAL(9,6) DEFAULT NULL,
  `longitude` DECIMAL(9,6) DEFAULT NULL,
  `suspended_reason` VARCHAR(500) DEFAULT NULL,
  `last_active_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_status` (`status`),
  KEY `idx_users_created_at` (`created_at`),
  KEY `idx_users_last_active` (`last_active_at`),
  KEY `idx_users_country` (`country_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `token` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) NOT NULL,
  `ip_address` VARCHAR(64) DEFAULT NULL,
  `user_agent` VARCHAR(500) DEFAULT NULL,
  `last_seen_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`token`),
  KEY `idx_sessions_user_id` (`user_id`),
  KEY `idx_sessions_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- 3. Creative Content, Generations & Projects
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `elements` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) DEFAULT NULL,
  `category` VARCHAR(100) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `storage_type` VARCHAR(40) NOT NULL DEFAULT 'ftp',
  `url` LONGTEXT DEFAULT NULL,
  `thumbnail_url` LONGTEXT DEFAULT NULL,
  `media_uuid` VARCHAR(120) DEFAULT NULL,
  `mime_type` VARCHAR(120) DEFAULT NULL,
  `file_size` BIGINT DEFAULT NULL,
  `data` LONGTEXT DEFAULT NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `is_public` TINYINT(1) NOT NULL DEFAULT 0,
  `moderation_status` VARCHAR(50) NOT NULL DEFAULT 'approved',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_elements_user` (`user_id`),
  KEY `idx_elements_category` (`category`),
  KEY `idx_elements_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `runs` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) DEFAULT NULL,
  `app_id` VARCHAR(100) DEFAULT NULL,
  `type` VARCHAR(100) NOT NULL,
  `provider_id` VARCHAR(100) DEFAULT NULL,
  `model` VARCHAR(255) DEFAULT NULL,
  `prompt` TEXT DEFAULT NULL,
  `result_url` LONGTEXT DEFAULT NULL,
  `media_uuid` VARCHAR(120) DEFAULT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'Completed',
  `cost` INT NOT NULL DEFAULT 5,
  `latency_ms` INT DEFAULT NULL,
  `error_message` TEXT DEFAULT NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `moderation_status` VARCHAR(50) NOT NULL DEFAULT 'approved',
  `metadata` LONGTEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_runs_user` (`user_id`),
  KEY `idx_runs_app` (`app_id`),
  KEY `idx_runs_type` (`type`),
  KEY `idx_runs_status` (`status`),
  KEY `idx_runs_provider` (`provider_id`),
  KEY `idx_runs_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `projects` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) DEFAULT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_projects_user` (`user_id`),
  KEY `idx_projects_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- 4. AI Providers, Models & Usage Telemetry
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `ai_providers` (
  `id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `slug` VARCHAR(100) NOT NULL,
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
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_provider_slug` (`slug`),
  KEY `idx_provider_enabled` (`is_enabled`, `priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ai_provider_models` (
  `id` VARCHAR(150) NOT NULL,
  `provider_id` VARCHAR(100) NOT NULL,
  `model_key` VARCHAR(200) NOT NULL,
  `display_name` VARCHAR(200) NOT NULL,
  `category` VARCHAR(60) NOT NULL DEFAULT 'image',
  `credit_cost` INT NOT NULL DEFAULT 5,
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `config_json` LONGTEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_apm_provider` (`provider_id`),
  KEY `idx_apm_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `provider_usage_logs` (
  `id` VARCHAR(255) NOT NULL,
  `provider_id` VARCHAR(100) NOT NULL,
  `model_key` VARCHAR(200) DEFAULT NULL,
  `user_id` VARCHAR(255) DEFAULT NULL,
  `status_code` INT DEFAULT NULL,
  `latency_ms` INT DEFAULT NULL,
  `is_error` TINYINT(1) NOT NULL DEFAULT 0,
  `error_message` TEXT DEFAULT NULL,
  `cost_credits` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pul_provider` (`provider_id`),
  KEY `idx_pul_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- 5. Finance, Subscriptions, Credit Packages & Ledger
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `transactions` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) DEFAULT NULL,
  `package_name` VARCHAR(255) DEFAULT NULL,
  `amount` VARCHAR(50) DEFAULT NULL,
  `amount_cents` INT NOT NULL DEFAULT 0,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
  `credits` INT DEFAULT 0,
  `tx_type` VARCHAR(50) NOT NULL DEFAULT 'purchase',
  `payment_method` VARCHAR(100) DEFAULT NULL,
  `reference_id` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'Completed',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tx_user` (`user_id`),
  KEY `idx_tx_status` (`status`),
  KEY `idx_tx_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- --------------------------------------------------------
-- 6. RBAC, Audit Logs & Activity Tracking
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `admin_roles` (
  `id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(500) DEFAULT NULL,
  `permissions_json` LONGTEXT NOT NULL,
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_role_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_activity_logs` (
  `id` VARCHAR(255) NOT NULL,
  `admin_user_id` VARCHAR(255) DEFAULT NULL,
  `admin_email` VARCHAR(255) DEFAULT NULL,
  `action` VARCHAR(150) NOT NULL,
  `target_type` VARCHAR(100) DEFAULT NULL,
  `target_id` VARCHAR(255) DEFAULT NULL,
  `details` LONGTEXT DEFAULT NULL,
  `ip_address` VARCHAR(64) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_aal_admin` (`admin_user_id`),
  KEY `idx_aal_action` (`action`),
  KEY `idx_aal_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_activity_logs` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) NOT NULL,
  `action` VARCHAR(150) NOT NULL,
  `app_id` VARCHAR(100) DEFAULT NULL,
  `ip_address` VARCHAR(64) DEFAULT NULL,
  `country` VARCHAR(100) DEFAULT NULL,
  `metadata` LONGTEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ual_user` (`user_id`),
  KEY `idx_ual_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- 7. Studio Features, Moderation, Notifications & Support
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `feature_settings` (
  `id` VARCHAR(100) NOT NULL,
  `feature_key` VARCHAR(150) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `category` VARCHAR(60) NOT NULL DEFAULT 'studio',
  `description` VARCHAR(500) DEFAULT NULL,
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `min_plan` VARCHAR(100) NOT NULL DEFAULT 'free',
  `allowed_roles_json` TEXT DEFAULT NULL,
  `default_model` VARCHAR(200) DEFAULT NULL,
  `rate_limit_per_hour` INT NOT NULL DEFAULT 60,
  `default_settings_json` LONGTEXT DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_feature_key` (`feature_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_notifications` (
  `id` VARCHAR(255) NOT NULL,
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
  PRIMARY KEY (`id`),
  KEY `idx_notif_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `content_reports` (
  `id` VARCHAR(255) NOT NULL,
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
  PRIMARY KEY (`id`),
  KEY `idx_reports_status` (`status`),
  KEY `idx_reports_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `support_tickets` (
  `id` VARCHAR(255) NOT NULL,
  `user_id` VARCHAR(255) DEFAULT NULL,
  `user_email` VARCHAR(255) NOT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'general',
  `priority` VARCHAR(40) NOT NULL DEFAULT 'medium',
  `status` VARCHAR(40) NOT NULL DEFAULT 'open',
  `assigned_admin_id` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ticket_status` (`status`),
  KEY `idx_ticket_user` (`user_id`),
  KEY `idx_ticket_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `support_ticket_messages` (
  `id` VARCHAR(255) NOT NULL,
  `ticket_id` VARCHAR(255) NOT NULL,
  `sender_id` VARCHAR(255) DEFAULT NULL,
  `sender_role` VARCHAR(40) NOT NULL DEFAULT 'user',
  `is_internal_note` TINYINT(1) NOT NULL DEFAULT 0,
  `message` TEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_stm_ticket` (`ticket_id`),
  KEY `idx_stm_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `config_key` VARCHAR(255) NOT NULL,
  `config_value` LONGTEXT DEFAULT NULL,
  PRIMARY KEY (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- 8. Non-destructive Default Seeds (Roles, Plans, Providers, Features)
-- --------------------------------------------------------

INSERT IGNORE INTO `admin_roles` (`id`, `name`, `description`, `permissions_json`, `is_system`) VALUES
('role_super_admin', 'Super Admin', 'Unrestricted access to all SPACIX platform modules, security, and database tools.', '["*"]', 1),
('role_admin', 'Admin', 'Full operational access across users, generations, providers, moderation, and support.', '["overview","users","generations","providers","finance","plans","studio","moderation","notifications","support","security"]', 1),
('role_moderator', 'Moderator', 'Content moderation, community reports, and user restriction controls.', '["overview","generations","moderation","support"]', 1),
('role_finance', 'Finance Manager', 'Transactions, refunds, credit packages, and subscription management.', '["overview","users","finance","plans"]', 1),
('role_support', 'Support Agent', 'Support ticket resolution and user account lookups.', '["overview","users","support","notifications"]', 1);

INSERT IGNORE INTO `subscription_plans` (`id`, `name`, `slug`, `price_monthly_cents`, `price_yearly_cents`, `monthly_credits`, `max_concurrent_jobs`, `features_json`, `allowed_models_json`, `trial_days`, `is_active`, `sort_order`) VALUES
('plan_free', 'Free Explorer', 'free', 0, 0, 500, 1, '["Standard image studio","Community gallery access"]', '["flux-schnell","sdxl-base"]', 0, 1, 1),
('plan_creator', 'Creator', 'creator', 1900, 18000, 5000, 3, '["All Image & Audio studios","Priority queue","Reusable elements library"]', '["flux-dev","kling-standard","elevenlabs-v2"]', 7, 1, 2),
('plan_pro', 'Pro Cinema Studio', 'pro', 4900, 46800, 20000, 8, '["Cinema Studio 4K video","27 camera movements","Commercial license","API routing priority"]', '["*"]', 7, 1, 3),
('plan_enterprise', 'Enterprise', 'enterprise', 14900, 142800, 100000, 25, '["Dedicated GPU concurrency","Custom LUTs & models","SLA & audit logs"]', '["*"]', 14, 1, 4);

INSERT IGNORE INTO `credit_packages` (`id`, `name`, `credits`, `price_cents`, `currency`, `bonus_credits`, `is_active`, `sort_order`) VALUES
('pkg_starter', 'Starter Pack (1,000 Credits)', 1000, 999, 'USD', 0, 1, 1),
('pkg_studio', 'Studio Pack (5,000 Credits)', 5000, 3999, 'USD', 500, 1, 2),
('pkg_production', 'Production Pack (25,000 Credits)', 25000, 14999, 'USD', 5000, 1, 3);

INSERT IGNORE INTO `ai_providers` (`id`, `name`, `slug`, `provider_type`, `base_url`, `auth_header`, `auth_prefix`, `health_check_path`, `models_json`, `pricing_json`, `priority`, `is_enabled`, `health_status`) VALUES
('runware', 'Runware AI', 'runware', 'multimodal', 'https://api.runware.ai/v1', 'Authorization', 'Bearer ', '', '["bfl:flux@3-image-klein","bfl:flux@3.1-image","runware:400@1","runware:100@1","runware:101@1","bfl:flux@erase","bfl:flux@outpainting","bfl:flux@vto","alibaba:qwen-image@3.0-pro","runware:500@1","runware:112@5","runware:controlnet-preprocess@depth","lightricks:ltx@2.5-pro","lightricks:ltx@2.5-fast","klingai:kling-video@3-standard","klingai:kling-video@3-pro","klingai:avatar@2.0-standard","minimax:h3@highspeed","minimax:h3@lite","alibaba:wan@3.0","prunaai:p-video@upscale","minimax:music@2.6","minimax:speech@2.8","mirelo:1@1","bytedance:seed-audio@1.0"]', '{"cost_per_image":4,"cost_per_video":20,"cost_per_audio":8}', 1, 1, 'unknown'),
('fal', 'fal.ai', 'fal', 'multimodal', 'https://fal.run', 'Authorization', 'Key ', '', '["fal-ai/flux-pro/v1.1","fal-ai/wan-2.1","fal-ai/kling-video/v1.6"]', '{"cost_per_image":5,"cost_per_video":25}', 2, 1, 'unknown'),
('openrouter', 'OpenRouter', 'openrouter', 'llm', 'https://openrouter.ai/api/v1', 'Authorization', 'Bearer ', '/models', '["google/gemini-2.5-flash","anthropic/claude-3.7-sonnet","openai/gpt-4o"]', '{"cost_per_1k_tokens":1}', 3, 1, 'unknown'),
('higgsfield', 'Open Higgsfield', 'higgsfield', 'video', 'https://api.higgsfield.ai/v1', 'Authorization', 'Bearer ', '/health', '["cinema-studio-v2","camera-control-27","character-motion"]', '{"cost_per_video":30}', 4, 1, 'unknown');

INSERT IGNORE INTO `ai_provider_models` (`id`, `provider_id`, `model_key`, `display_name`, `category`, `credit_cost`, `is_enabled`) VALUES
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
('rw_seed_audio', 'runware', 'bytedance:seed-audio@1.0', 'ByteDance SeedAudio 1.0', 'audio', 8, 1);

INSERT IGNORE INTO `feature_settings` (`id`, `feature_key`, `name`, `category`, `description`, `is_enabled`, `min_plan`, `default_model`, `rate_limit_per_hour`) VALUES
('feat_cinema_video', 'cinema_studio_video', 'Cinema Studio Video', 'video', 'Full cinematic video generation with 27 camera movements and lighting controls.', 1, 'creator', 'lightricks:ltx@2.5-pro', 40),
('feat_image_studio', 'image_generation', 'Image Generation Studio', 'image', 'High-resolution image synthesis with camera bodies, lenses, and LUTs.', 1, 'free', 'bfl:flux@3-image-klein', 120),
('feat_audio_studio', 'audio_voice_studio', 'Audio & Voice Studio', 'audio', 'Voice synthesis, sound effects, and music production.', 1, 'free', 'minimax:music@2.6', 80),
('feat_music_video', 'music_video_studio', 'Music Video Studio', 'studio', 'Multi-step music video workflow with lip-sync and beat timeline.', 1, 'creator', 'klingai:avatar@2.0-standard', 30),
('feat_reusable', 'reusable_elements', 'Reusable Elements (@ Mentions)', 'studio', 'Saved characters, outfits, locations, and audio stems.', 1, 'free', 'internal', 200);

COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
