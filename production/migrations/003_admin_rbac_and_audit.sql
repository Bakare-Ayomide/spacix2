-- Migration 003: Admin RBAC Roles, Admin Activity Audit Logs & User Activity Logs
-- Rollback guidance:
--   DROP TABLE IF EXISTS user_activity_logs;
--   DROP TABLE IF EXISTS admin_activity_logs;
--   DROP TABLE IF EXISTS admin_roles;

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

INSERT IGNORE INTO `admin_roles` (`id`, `name`, `description`, `permissions_json`, `is_system`) VALUES
('role_super_admin', 'Super Admin', 'Unrestricted access to all SPACIX platform modules, security, and database tools.', '["*"]', 1),
('role_admin', 'Admin', 'Full operational access across users, generations, providers, moderation, and support.', '["overview","users","generations","providers","finance","plans","studio","moderation","notifications","support","security"]', 1),
('role_moderator', 'Moderator', 'Content moderation, community reports, and user restriction controls.', '["overview","generations","moderation","support"]', 1),
('role_finance', 'Finance Manager', 'Transactions, refunds, credit packages, and subscription management.', '["overview","users","finance","plans"]', 1),
('role_support', 'Support Agent', 'Support ticket resolution and user account lookups.', '["overview","users","support","notifications"]', 1);
