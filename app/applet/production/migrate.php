<?php
/**
 * SPACIX MySQL Production Migration & Seeder Script
 */
require_once __DIR__ . '/config/database.php';
$config = require __DIR__ . '/config/database.php';

echo "[migrate] Connecting to MySQL at {$config['host']}:{$config['port']}...\n";

try {
    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=%s', $config['host'], $config['port'], $config['database'], $config['charset']);
    $pdo = new PDO($dsn, $config['username'], $config['password'], $config['options']);
    echo "[migrate] Connected successfully to database '{$config['database']}'.\n";

    $schemaSql = file_get_contents(__DIR__ . '/database/schema.sql');
    // Execute statements one by one
    $statements = array_filter(array_map('trim', explode(';', $schemaSql)));
    foreach ($statements as $stmt) {
        if (!empty($stmt)) {
            $pdo->exec($stmt);
        }
    }
    echo "[migrate] Database schema applied successfully.\n";

    // Ensure default admin user earr.music@gmail.com exists
    $adminEmail = 'earr.music@gmail.com';
    $adminPasswordHash = password_hash('@f33rinimi', PASSWORD_BCRYPT);
    $adminId = 'usr_admin_earr';

    $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ? LIMIT 1");
    $stmt->execute([$adminEmail]);
    $existing = $stmt->fetch();

    if ($existing) {
        $update = $pdo->prepare("UPDATE users SET password_hash = ?, is_admin = 1, status = 'active' WHERE id = ?");
        $update->execute([$adminPasswordHash, $existing['id']]);
        echo "[migrate] Updated admin user {$adminEmail}.\n";
    } else {
        $insert = $pdo->prepare("INSERT INTO users (id, email, password_hash, display_name, is_admin, email_verified, status) VALUES (?, ?, ?, 'Earr Admin', 1, 1, 'active')");
        $insert->execute([$adminId, $adminEmail, $adminPasswordHash]);
        echo "[migrate] Created admin user {$adminEmail}.\n";
    }

    echo "[migrate] Migration and seeding completed successfully.\n";
} catch (Exception $e) {
    echo "[migrate] ERROR: " . $e->getMessage() . "\n";
    exit(1);
}
