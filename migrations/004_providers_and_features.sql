-- Migration 004: AI Providers, Provider Models, Usage Telemetry & Studio Feature Controls
-- Rollback guidance:
--   DROP TABLE IF EXISTS feature_settings;
--   DROP TABLE IF EXISTS provider_usage_logs;
--   DROP TABLE IF EXISTS ai_provider_models;
--   DROP TABLE IF EXISTS ai_providers;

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

INSERT IGNORE INTO `ai_providers` (`id`, `name`, `slug`, `provider_type`, `base_url`, `auth_header`, `auth_prefix`, `health_check_path`, `models_json`, `pricing_json`, `priority`, `is_enabled`, `health_status`) VALUES
('runware', 'Runware AI', 'runware', 'image', 'https://api.runware.ai/v1', 'Authorization', 'Bearer ', '', '["runware:100@1","runware:101@1","klingai:3@1"]', '{"cost_per_image":4,"cost_per_video":20}', 1, 1, 'unknown'),
('fal', 'fal.ai', 'fal', 'multimodal', 'https://fal.run', 'Authorization', 'Key ', '', '["fal-ai/flux-pro/v1.1","fal-ai/wan-2.1","fal-ai/kling-video/v1.6"]', '{"cost_per_image":5,"cost_per_video":25}', 2, 1, 'unknown'),
('openrouter', 'OpenRouter', 'openrouter', 'llm', 'https://openrouter.ai/api/v1', 'Authorization', 'Bearer ', '/models', '["google/gemini-2.5-flash","anthropic/claude-3.7-sonnet","openai/gpt-4o"]', '{"cost_per_1k_tokens":1}', 3, 1, 'unknown'),
('higgsfield', 'Open Higgsfield', 'higgsfield', 'video', 'https://api.higgsfield.ai/v1', 'Authorization', 'Bearer ', '/health', '["cinema-studio-v2","camera-control-27","character-motion"]', '{"cost_per_video":30}', 4, 1, 'unknown');

INSERT IGNORE INTO `feature_settings` (`id`, `feature_key`, `name`, `category`, `description`, `is_enabled`, `min_plan`, `default_model`, `rate_limit_per_hour`) VALUES
('feat_cinema_video', 'cinema_studio_video', 'Cinema Studio Video', 'video', 'Full cinematic video generation with 27 camera movements and lighting controls.', 1, 'creator', 'cinema-studio-v2', 40),
('feat_image_studio', 'image_generation', 'Image Generation Studio', 'image', 'High-resolution image synthesis with camera bodies, lenses, and LUTs.', 1, 'free', 'fal-ai/flux-pro/v1.1', 120),
('feat_audio_studio', 'audio_voice_studio', 'Audio & Voice Studio', 'audio', 'Voice synthesis, sound effects, and music production.', 1, 'free', 'elevenlabs-v2', 80),
('feat_music_video', 'music_video_studio', 'Music Video Studio', 'studio', 'Multi-step music video workflow with lip-sync and beat timeline.', 1, 'creator', 'sync-lipsync-2', 30),
('feat_reusable', 'reusable_elements', 'Reusable Elements (@ Mentions)', 'studio', 'Saved characters, outfits, locations, and audio stems.', 1, 'free', 'internal', 200);
