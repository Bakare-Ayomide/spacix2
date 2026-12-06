-- Migration 006: Content Moderation, System Notifications & Support Tickets
-- Rollback guidance:
--   DROP TABLE IF EXISTS support_ticket_messages;
--   DROP TABLE IF EXISTS support_tickets;
--   DROP TABLE IF EXISTS content_reports;
--   DROP TABLE IF EXISTS system_notifications;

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
