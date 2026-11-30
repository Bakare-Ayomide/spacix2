<?php
/**
 * SPACIX PHP History Service
 */
class HistoryService {
    public static function listGenerations(?string $userId = null, int $limit = 100): array {
        if ($userId) {
            return Database::fetchAll("SELECT * FROM user_generations WHERE user_id = ? ORDER BY created_at DESC LIMIT ?", [$userId, $limit]);
        }
        return Database::fetchAll("SELECT * FROM user_generations ORDER BY created_at DESC LIMIT ?", [$limit]);
    }

    public static function getGeneration(string $id): ?array {
        return Database::fetchOne("SELECT * FROM user_generations WHERE id = ? LIMIT 1", [$id]);
    }

    public static function saveGeneration(array $data): void {
        Database::execute(
            "INSERT INTO user_generations (id, user_id, app_id, provider_id, media_type, status, prompt, preset_id, settings_json, seconds, total_seconds, created_at, started_at, finished_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE status = VALUES(status), finished_at = VALUES(finished_at), seconds = VALUES(seconds)",
            [
                $data['id'],
                $data['user_id'] ?? null,
                $data['app_id'],
                $data['provider_id'] ?? null,
                $data['media_type'] ?? 'image',
                $data['status'] ?? 'queued',
                $data['prompt'] ?? null,
                $data['preset_id'] ?? null,
                json_encode($data['settings'] ?? []),
                $data['seconds'] ?? 0,
                $data['total_seconds'] ?? 0,
                $data['created_at'] ?? date('Y-m-d H:i:s'),
                $data['started_at'] ?? null,
                $data['finished_at'] ?? null,
            ]
        );
    }
}
