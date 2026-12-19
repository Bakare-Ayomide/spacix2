CREATE TABLE IF NOT EXISTS `frontend_assets` (
    `id` VARCHAR(255) NOT NULL PRIMARY KEY,
    `asset_key` VARCHAR(150) NOT NULL UNIQUE,
    `title` VARCHAR(255) NOT NULL,
    `category` VARCHAR(100) NOT NULL DEFAULT 'General',
    `media_type` VARCHAR(50) NOT NULL DEFAULT 'image',
    `file_url` LONGTEXT NOT NULL,
    `file_path` VARCHAR(500) DEFAULT NULL,
    `file_size` BIGINT DEFAULT NULL,
    `mime_type` VARCHAR(100) DEFAULT NULL,
    `usage_context` TEXT DEFAULT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY `idx_fa_category` (`category`),
    KEY `idx_fa_key` (`asset_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `frontend_assets` (`id`, `asset_key`, `title`, `category`, `media_type`, `file_url`, `usage_context`) VALUES
('fa_hero', 'hero_banner', 'Main Hero Promotional Banner', 'Hero Banners', 'image', './brand/logo.png', 'Landing page hero background and header showcase'),
('fa_eff_human', 'effects_human', 'Human Effect Preview', 'Effects', 'image', './brand/logo.png', 'Human effect and transformation preset thumbnail'),
('fa_eff_bold', 'effects_bold', 'Bold Style Effect', 'Effects', 'image', './brand/logo.png', 'Bold artistic style filter preview'),
('fa_v_preview', 'video_studio_preview', 'Video Studio Preview', 'Video Studio', 'image', './brand/logo.png', 'Video creation studio overview banner'),
('fa_i_preview', 'image_studio_preview', 'Image Studio Preview', 'Image Studio', 'image', './brand/logo.png', 'Image synthesis studio overview banner'),
('fa_mv_thumb', 'music_video_thumbnail', 'Music Video Thumbnail', 'Thumbnails', 'image', './brand/logo.png', 'Default music video workflow card thumbnail'),
('fa_logo', 'logo_brand', 'Official Flontmie Logo', 'Logos', 'image', './brand/logo.png', 'Primary platform logo in topbar and auth screens'),
('fa_favicon', 'favicon_brand', 'Platform Favicon', 'Logos', 'image', './brand/favicon.png', 'Browser tab icon');
