<?php
/**
 * SPACIX PHP Authentication and Session Management
 */
class Auth {
    const SESSION_COOKIE_NAME = 'spacix_sid';

    public static function hashPassword(string $password): string {
        return password_hash($password, PASSWORD_BCRYPT);
    }

    public static function verifyPassword(string $password, string $hash): bool {
        return password_verify($password, $hash);
    }

    public static function generateToken(): string {
        return bin2hex(random_bytes(32));
    }

    public static function hashToken(string $token): string {
        return hash('sha256', $token);
    }

    public static function resolveUser(): ?array {
        $headers = function_exists('getallheaders') ? getallheaders() : [];
        $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        $token = null;

        if (preg_match('/Bearer\s+(.*)$/i', $authHeader, $matches)) {
            $token = trim($matches[1]);
        } elseif (isset($_COOKIE[self::SESSION_COOKIE_NAME])) {
            $token = $_COOKIE[self::SESSION_COOKIE_NAME];
        }

        if (!$token) {
            return null;
        }

        $tokenHash = self::hashToken($token);
        $sql = "SELECT u.* FROM user_sessions s JOIN users u ON s.user_id = u.id WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.status = 'active' LIMIT 1";
        $user = Database::fetchOne($sql, [$tokenHash]);

        if ($user) {
            $roles = Database::fetchAll("SELECT role_id FROM user_roles WHERE user_id = ?", [$user['id']]);
            $user['roles'] = array_column($roles, 'role_id');
            if ($user['is_admin']) {
                $user['roles'][] = 'admin';
            }
        }

        return $user;
    }
}
