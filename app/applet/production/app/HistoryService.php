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
}
