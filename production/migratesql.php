<?php
header('Content-Type: application/json');
ini_set('display_errors', 0);
error_reporting(E_ALL);

$secretToken = 'spacix_secure_migrate_2026';
$providedToken = $_GET['token'] ?? '';

if ($providedToken !== $secretToken) {
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Unauthorized migration token']);
    exit();
}

$hosts = ['102.203.116.13', 'localhost', '127.0.0.1'];
$port = '3306';
$db   = 'aixdqvdz_spacix';
$user = 'aixdqvdz_spacix';
$pass = '@f33rinimi';

$pdo = null;
$connectedHost = '';

foreach ($hosts as $host) {
    $dsn = "mysql:host=$host;port=$port;dbname=$db;charset=utf8mb4";
    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 15
        ]);
        $connectedHost = $host;
        break;
    } catch (PDOException $e) {
        continue;
    }
}

if (!$pdo) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Failed to connect to MySQL database via any host']);
    exit();
}

$migrations = [];

try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        migration_name VARCHAR(255) UNIQUE NOT NULL,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

    function runMigration($pdo, $name, $sql, &$migrations) {
        $stmt = $pdo->prepare("SELECT id FROM schema_migrations WHERE migration_name = ?");
        $stmt->execute([$name]);
        if (!$stmt->fetch()) {
            $pdo->exec($sql);
            $ins = $pdo->prepare("INSERT INTO schema_migrations (migration_name) VALUES (?)");
            $ins->execute([$name]);
            $migrations[] = ['migration' => $name, 'status' => 'executed'];
        } else {
            $migrations[] = ['migration' => $name, 'status' => 'already_executed'];
        }
    }

    runMigration($pdo, '001_create_users_table', "CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(100) DEFAULT 'Creator',
        credits INT DEFAULT 1000,
        status VARCHAR(50) DEFAULT 'Active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $migrations);

    runMigration($pdo, '002_create_sessions_table', "CREATE TABLE IF NOT EXISTS sessions (
        token VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $migrations);

    runMigration($pdo, '003_create_elements_table', "CREATE TABLE IF NOT EXISTS elements (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        category VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        data LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $migrations);

    runMigration($pdo, '004_create_runs_table', "CREATE TABLE IF NOT EXISTS runs (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        type VARCHAR(100) NOT NULL,
        model VARCHAR(255),
        prompt TEXT,
        result_url LONGTEXT,
        status VARCHAR(50) DEFAULT 'Completed',
        cost INT DEFAULT 5,
        metadata LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $migrations);

    runMigration($pdo, '005_create_projects_table', "CREATE TABLE IF NOT EXISTS projects (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        title VARCHAR(255) NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $migrations);

    runMigration($pdo, '006_create_transactions_table', "CREATE TABLE IF NOT EXISTS transactions (
        id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        package_name VARCHAR(255),
        amount VARCHAR(50),
        credits INT,
        status VARCHAR(50) DEFAULT 'Completed',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $migrations);

    runMigration($pdo, '007_create_settings_table', "CREATE TABLE IF NOT EXISTS settings (
        config_key VARCHAR(255) PRIMARY KEY,
        config_value LONGTEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $migrations);

    $adminEmail = 'earr.music@gmail.com';
    $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$adminEmail]);
    if (!$stmt->fetch()) {
        $hash = password_hash('@f33rinimi', PASSWORD_BCRYPT);
        $ins = $pdo->prepare("INSERT INTO users (id, name, email, password_hash, role, credits, status) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $ins->execute(['u_admin', 'Alex Rivers (Admin)', $adminEmail, $hash, 'Super Admin', 50000, 'Active']);
    }

    $tablesStmt = $pdo->query("SHOW TABLES");
    $tables = $tablesStmt->fetchAll(PDO::FETCH_COLUMN);

    echo json_encode([
        'success' => true,
        'connected_host' => $connectedHost,
        'database' => $db,
        'migrations' => $migrations,
        'tables' => $tables,
        'message' => 'All database migrations executed successfully on cPanel server.'
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
