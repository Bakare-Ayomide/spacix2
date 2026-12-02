<?php
/**
 * SPACIX PDO Database Manager with Localhost Fallback, Auto-Migration and Seeding
 */
class Database {
    private static ?PDO $instance = null;

    public static function getConnection(): PDO {
        if (self::$instance === null) {
            $config = require __DIR__ . '/../config/database.php';
            try {
                $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=%s', $config['host'], $config['port'], $config['database'], $config['charset']);
                self::$instance = new PDO($dsn, $config['username'], $config['password'], $config['options']);
            } catch (Exception $e) {
                // Fallback to localhost if remote host is restricted
                $dsn = sprintf('mysql:host=localhost;port=%s;dbname=%s;charset=%s', $config['port'], $config['database'], $config['charset']);
                self::$instance = new PDO($dsn, $config['username'], $config['password'], $config['options']);
            }
            self::$instance->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            self::autoMigrate(self::$instance);
        }
        return self::$instance;
    }

    private static function autoMigrate(PDO $pdo): void {
        try {
            $stmt = $pdo->query("SHOW TABLES LIKE 'users'");
            if ($stmt->rowCount() === 0) {
                $schemaPath = __DIR__ . '/../database/schema.sql';
                if (file_exists($schemaPath)) {
                    $sql = file_get_contents($schemaPath);
                    $queries = array_filter(array_map('trim', explode(';', $sql)));
                    foreach ($queries as $q) {
                        if (!empty($q)) {
                            try {
                                $pdo->exec($q);
                            } catch (Exception $ex) {}
                        }
                    }
                }
                $adminEmail = 'earr.music@gmail.com';
                $adminPass = password_hash('@f33rinimi', PASSWORD_BCRYPT);
                $stmtIns = $pdo->prepare("INSERT IGNORE INTO users (id, email, password_hash, display_name, is_admin, email_verified, status) VALUES ('usr_admin_earr', ?, ?, 'Earr Admin', 1, 1, 'active')");
                $stmtIns->execute([$adminEmail, $adminPass]);
            }
        } catch (Exception $e) {}
    }

    public static function execute(string $sql, array $params = []): PDOStatement {
        $pdo = self::getConnection();
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    }

    public static function fetchAll(string $sql, array $params = []): array {
        return self::execute($sql, $params)->fetchAll();
    }

    public static function fetchOne(string $sql, array $params = []): ?array {
        $row = self::execute($sql, $params)->fetch();
        return $row !== false ? $row : null;
    }
}
