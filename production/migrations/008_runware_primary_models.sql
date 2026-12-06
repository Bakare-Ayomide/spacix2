-- Migration 008: Make Runware the Primary AI Provider & Persist User Elements / Generation URLs
-- Idempotent for MySQL 5.7+ / 8.0+

SET @db = DATABASE();

-- 1. Extend elements for FTP & Runware Storage persistence
SET @c1 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'elements' AND COLUMN_NAME = 'storage_type');
SET @q1 = IF(@c1 = 0, "ALTER TABLE `elements` ADD COLUMN `storage_type` VARCHAR(40) NOT NULL DEFAULT 'ftp'", "SELECT 1");
PREPARE s1 FROM @q1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @c2 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'elements' AND COLUMN_NAME = 'url');
SET @q2 = IF(@c2 = 0, "ALTER TABLE `elements` ADD COLUMN `url` LONGTEXT DEFAULT NULL", "SELECT 1");
PREPARE s2 FROM @q2; EXECUTE s2; DEALLOCATE PREPARE s2;

SET @c3 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'elements' AND COLUMN_NAME = 'thumbnail_url');
SET @q3 = IF(@c3 = 0, "ALTER TABLE `elements` ADD COLUMN `thumbnail_url` LONGTEXT DEFAULT NULL", "SELECT 1");
PREPARE s3 FROM @q3; EXECUTE s3; DEALLOCATE PREPARE s3;

SET @c4 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'elements' AND COLUMN_NAME = 'media_uuid');
SET @q4 = IF(@c4 = 0, "ALTER TABLE `elements` ADD COLUMN `media_uuid` VARCHAR(120) DEFAULT NULL", "SELECT 1");
PREPARE s4 FROM @q4; EXECUTE s4; DEALLOCATE PREPARE s4;

SET @c5 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'elements' AND COLUMN_NAME = 'mime_type');
SET @q5 = IF(@c5 = 0, "ALTER TABLE `elements` ADD COLUMN `mime_type` VARCHAR(120) DEFAULT NULL", "SELECT 1");
PREPARE s5 FROM @q5; EXECUTE s5; DEALLOCATE PREPARE s5;

SET @c6 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'elements' AND COLUMN_NAME = 'file_size');
SET @q6 = IF(@c6 = 0, "ALTER TABLE `elements` ADD COLUMN `file_size` BIGINT DEFAULT NULL", "SELECT 1");
PREPARE s6 FROM @q6; EXECUTE s6; DEALLOCATE PREPARE s6;

-- 2. Extend runs for app scoping and Runware mediaStorage UUID tracking
SET @r1 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'runs' AND COLUMN_NAME = 'app_id');
SET @qr1 = IF(@r1 = 0, "ALTER TABLE `runs` ADD COLUMN `app_id` VARCHAR(100) DEFAULT NULL", "SELECT 1");
PREPARE sr1 FROM @qr1; EXECUTE sr1; DEALLOCATE PREPARE sr1;

SET @r2 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'runs' AND COLUMN_NAME = 'media_uuid');
SET @qr2 = IF(@r2 = 0, "ALTER TABLE `runs` ADD COLUMN `media_uuid` VARCHAR(120) DEFAULT NULL", "SELECT 1");
PREPARE sr2 FROM @qr2; EXECUTE sr2; DEALLOCATE PREPARE sr2;

SET @ri1 = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'runs' AND INDEX_NAME = 'idx_runs_app');
SET @qri1 = IF(@ri1 = 0, "CREATE INDEX `idx_runs_app` ON `runs` (`app_id`)", "SELECT 1");
PREPARE sri1 FROM @qri1; EXECUTE sri1; DEALLOCATE PREPARE sri1;

-- 3. Promote Runware to priority 1 multimodal provider across image, video & audio
UPDATE `ai_providers`
SET
  `provider_type` = 'multimodal',
  `priority` = 1,
  `is_enabled` = 1,
  `models_json` = '["bfl:flux@3-image-klein","bfl:flux@3.1-image","runware:400@1","runware:100@1","runware:101@1","bfl:flux@erase","bfl:flux@outpainting","bfl:flux@vto","alibaba:qwen-image@3.0-pro","runware:500@1","runware:112@5","runware:controlnet-preprocess@depth","lightricks:ltx@2.5-pro","lightricks:ltx@2.5-fast","klingai:kling-video@3-standard","klingai:kling-video@3-pro","klingai:avatar@2.0-standard","minimax:h3@highspeed","minimax:h3@lite","alibaba:wan@3.0","prunaai:p-video@upscale","minimax:music@2.6","minimax:speech@2.8","mirelo:1@1","bytedance:seed-audio@1.0"]',
  `pricing_json` = '{"cost_per_image":4,"cost_per_video":20,"cost_per_audio":8}'
WHERE `id` = 'runware';

UPDATE `ai_providers` SET `priority` = 2 WHERE `id` = 'fal' AND `priority` <= 1;
UPDATE `ai_providers` SET `priority` = 3 WHERE `id` = 'openrouter' AND `priority` <= 2;
UPDATE `ai_providers` SET `priority` = 4 WHERE `id` = 'higgsfield' AND `priority` <= 3;

-- 4. Seed official Runware AIR model catalog into ai_provider_models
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

-- 5. Align studio feature default models to Runware
UPDATE `feature_settings` SET `default_model` = 'lightricks:ltx@2.5-pro' WHERE `feature_key` = 'cinema_studio_video';
UPDATE `feature_settings` SET `default_model` = 'bfl:flux@3-image-klein' WHERE `feature_key` = 'image_generation';
UPDATE `feature_settings` SET `default_model` = 'minimax:music@2.6' WHERE `feature_key` = 'audio_voice_studio';
UPDATE `feature_settings` SET `default_model` = 'klingai:avatar@2.0-standard' WHERE `feature_key` = 'music_video_studio';
