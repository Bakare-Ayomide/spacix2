<?php
// SPACIX Core Database, Security, Encryption & RBAC Helpers (PHP 7.4+ / 8.x)
if (!headers_sent()) {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Admin-Token, X-Guest-Id, X-Requested-With');
}
if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

function getClientIp(): string {
    $keys = ['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP', 'REMOTE_ADDR'];
    foreach ($keys as $k) {
        if (!empty($_SERVER[$k])) {
            $parts = explode(',', (string)$_SERVER[$k]);
            return substr(trim($parts[0]), 0, 64);
        }
    }
    return '0.0.0.0';
}

function getDB(): ?PDO {
    static $cachedPdo = null;
    static $attempted = false;
    if ($attempted) return $cachedPdo;
    $attempted = true;

    $cfgPath = __DIR__ . '/config.php';
    $cfg = file_exists($cfgPath) ? (require $cfgPath) : [];

    $hosts = !empty($cfg['db_host'])
        ? [$cfg['db_host'], 'localhost', '127.0.0.1']
        : ['localhost', '127.0.0.1', '102.203.116.13'];
    $port = $cfg['db_port'] ?? '3306';
    $db   = $cfg['db_name'] ?? 'aixdqvdz_flontmie';
    $user = $cfg['db_user'] ?? 'aixdqvdz_flontmie';
    $pass = $cfg['db_pass'] ?? '@f33rinimi';

    foreach (array_unique($hosts) as $host) {
        $dsn = "mysql:host=$host;port=$port;dbname=$db;charset=utf8mb4";
        try {
            $pdo = new PDO($dsn, $user, $pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_TIMEOUT => 3,
                PDO::ATTR_PERSISTENT => true,
                PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
            ]);
            $cachedPdo = $pdo;
            return $pdo;
        } catch (PDOException $e) {
            continue;
        }
    }
    return null;
}

function sendJson($data, int $statusCode = 200): void {
    http_response_code($statusCode);
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit();
}

function readJsonBody(): array {
    $raw = file_get_contents('php://input');
    if ($raw !== false && $raw !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) return $decoded;
    }
    return is_array($_POST) ? $_POST : [];
}

function makeId(string $prefix = 'id'): string {
    return $prefix . '_' . bin2hex(random_bytes(8));
}

function getBearerToken(): ?string {
    $headers = null;
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $headers = trim((string)$_SERVER['HTTP_AUTHORIZATION']);
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $headers = trim((string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION']);
    } elseif (!empty($_SERVER['Authorization'])) {
        $headers = trim((string)$_SERVER['Authorization']);
    } elseif (function_exists('apache_request_headers')) {
        $reqHeaders = apache_request_headers();
        if (is_array($reqHeaders)) {
            $normalized = array_change_key_case($reqHeaders, CASE_LOWER);
            if (!empty($normalized['authorization'])) {
                $headers = trim((string)$normalized['authorization']);
            } elseif (!empty($normalized['x-admin-token'])) {
                return trim((string)$normalized['x-admin-token']);
            }
        }
    }
    if (!empty($headers) && preg_match('/Bearer\s+(\S+)/i', $headers, $matches)) {
        return $matches[1];
    }
    if (!empty($_SERVER['HTTP_X_ADMIN_TOKEN'])) {
        return trim((string)$_SERVER['HTTP_X_ADMIN_TOKEN']);
    }
    return null;
}

function getEncryptionKey(PDO $pdo): string {
    static $encKey = null;
    if ($encKey !== null) return $encKey;

    $envKey = getenv('SPACIX_APP_KEY');
    if ($envKey && strlen($envKey) >= 16) {
        $encKey = hash('sha256', $envKey, true);
        return $encKey;
    }

    $cfgPath = __DIR__ . '/config.php';
    if (file_exists($cfgPath)) {
        $cfg = require $cfgPath;
        if (!empty($cfg['app_key'])) {
            $encKey = hash('sha256', $cfg['app_key'], true);
            return $encKey;
        }
    }

    try {
        $stmt = $pdo->prepare("SELECT config_value FROM settings WHERE config_key = 'app_enc_key'");
        $stmt->execute();
        $row = $stmt->fetch();
        if ($row && !empty($row['config_value'])) {
            $encKey = hash('sha256', $row['config_value'], true);
            return $encKey;
        }
        $generated = bin2hex(random_bytes(32));
        $ins = $pdo->prepare("INSERT IGNORE INTO settings (config_key, config_value) VALUES ('app_enc_key', ?)");
        $ins->execute([$generated]);
        $encKey = hash('sha256', $generated, true);
        return $encKey;
    } catch (Throwable $e) {
        $encKey = hash('sha256', __DIR__ . '|aixdqvdz_spacix', true);
        return $encKey;
    }
}

function encryptSecret(PDO $pdo, string $plain): string {
    $plain = trim($plain);
    if ($plain === '') return '';
    if (!function_exists('openssl_encrypt')) {
        return 'b64:' . base64_encode($plain);
    }
    $key = getEncryptionKey($pdo);
    $iv = random_bytes(16);
    $cipher = openssl_encrypt($plain, 'AES-256-CBC', $key, OPENSSL_RAW_DATA, $iv);
    return 'enc1:' . base64_encode($iv . $cipher);
}

function decryptSecret(PDO $pdo, ?string $stored): string {
    if (!$stored) return '';
    if (strpos($stored, 'enc1:') === 0 && function_exists('openssl_decrypt')) {
        $raw = base64_decode(substr($stored, 5), true);
        if ($raw === false || strlen($raw) <= 16) return '';
        $iv = substr($raw, 0, 16);
        $cipher = substr($raw, 16);
        $plain = openssl_decrypt($cipher, 'AES-256-CBC', getEncryptionKey($pdo), OPENSSL_RAW_DATA, $iv);
        return $plain !== false ? $plain : '';
    }
    if (strpos($stored, 'b64:') === 0) {
        $dec = base64_decode(substr($stored, 4), true);
        return $dec !== false ? $dec : '';
    }
    return $stored;
}

function maskSecret(?string $plain): string {
    $plain = trim((string)$plain);
    if ($plain === '') return '';
    $len = strlen($plain);
    if ($len <= 8) return str_repeat('•', $len);
    return substr($plain, 0, 4) . '••••••••' . substr($plain, -4);
}

function getRolePermissions(PDO $pdo, string $roleName): array {
    $defaultMap = [
        'Super Admin' => ['*'],
        'Admin' => ['overview', 'users', 'generations', 'providers', 'finance', 'plans', 'studio', 'moderation', 'notifications', 'support', 'security'],
        'Moderator' => ['overview', 'generations', 'moderation', 'support'],
        'Finance Manager' => ['overview', 'users', 'finance', 'plans'],
        'Support Agent' => ['overview', 'users', 'support', 'notifications'],
    ];
    try {
        $stmt = $pdo->prepare("SELECT permissions_json FROM admin_roles WHERE name = ? LIMIT 1");
        $stmt->execute([$roleName]);
        $row = $stmt->fetch();
        if ($row && !empty($row['permissions_json'])) {
            $perms = json_decode($row['permissions_json'], true);
            if (is_array($perms)) return $perms;
        }
    } catch (Throwable $e) {
        // fallback to defaults if table hasn't migrated yet
    }
    return $defaultMap[$roleName] ?? [];
}

function getAuthenticatedUser(PDO $pdo): ?array {
    $token = getBearerToken();
    if (!$token) return null;

    $stmt = $pdo->prepare("
        SELECT u.id, u.name, u.email, u.role, u.credits, u.status, u.email_verified,
               u.subscription_tier, u.country, u.country_code, u.city, u.last_active_at, u.created_at,
               s.token AS session_token, s.last_seen_at
        FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ?
        LIMIT 1
    ");
    $stmt->execute([$token]);
    $user = $stmt->fetch();
    if (!$user) return null;

    // Best-effort touch last_active_at if older than 2 minutes
    try {
        $lastSeen = $user['last_seen_at'] ? strtotime($user['last_seen_at']) : 0;
        if (time() - $lastSeen > 120) {
            $pdo->prepare("UPDATE sessions SET last_seen_at = NOW() WHERE token = ?")->execute([$token]);
            $pdo->prepare("UPDATE users SET last_active_at = NOW() WHERE id = ?")->execute([$user['id']]);
        }
    } catch (Throwable $e) {
        // ignore if columns not migrated yet
    }

    return $user;
}

function requireAdmin(?string $requiredPermission = null): array {
    $token = getBearerToken();
    if (!$token) {
        sendJson(['success' => false, 'error' => 'Authentication token required'], 401);
    }

    $pdo = getDB();
    if (!$pdo) {
        sendJson(['success' => false, 'error' => 'MySQL database unavailable'], 503);
    }

    $user = getAuthenticatedUser($pdo);
    if (!$user) {
        sendJson(['success' => false, 'error' => 'Invalid or expired session token'], 401);
    }

    if (strtolower((string)$user['status']) !== 'active') {
        sendJson(['success' => false, 'error' => 'Account is suspended or inactive'], 403);
    }

    $perms = getRolePermissions($pdo, (string)$user['role']);
    if (empty($perms)) {
        sendJson(['success' => false, 'error' => 'Forbidden: Admin privileges required'], 403);
    }

    if ($requiredPermission !== null && !in_array('*', $perms, true) && !in_array($requiredPermission, $perms, true)) {
        sendJson(['success' => false, 'error' => 'Forbidden: Missing permission (' . $requiredPermission . ')'], 403);
    }

    $user['permissions'] = $perms;
    return ['pdo' => $pdo, 'user' => $user];
}

function logAdminAction(PDO $pdo, array $adminUser, string $action, ?string $targetType = null, ?string $targetId = null, $details = null): void {
    try {
        $detailsStr = is_string($details) ? $details : ($details !== null ? json_encode($details, JSON_UNESCAPED_UNICODE) : null);
        $stmt = $pdo->prepare("
            INSERT INTO admin_activity_logs (id, admin_user_id, admin_email, action, target_type, target_id, details, ip_address)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            makeId('aal'),
            $adminUser['id'] ?? null,
            $adminUser['email'] ?? null,
            $action,
            $targetType,
            $targetId,
            $detailsStr,
            getClientIp()
        ]);
    } catch (Throwable $e) {
        // Do not crash mutation if audit table hasn't been created yet
    }
}

function getGuestIdFromRequest(array $body = []): ?string {
    $raw = $_SERVER['HTTP_X_GUEST_ID'] ?? ($_GET['guest_id'] ?? ($body['guest_id'] ?? ''));
    $raw = trim((string)$raw);
    if ($raw !== '' && preg_match('/^guest_[a-zA-Z0-9_-]{8,64}$/', $raw)) {
        return $raw;
    }
    return null;
}

function getActorScope(?array $authUser, array $body = []): ?string {
    if ($authUser && !empty($authUser['id'])) {
        return (string)$authUser['id'];
    }
    return getGuestIdFromRequest($body);
}

function claimGuestData(PDO $pdo, string $userId, ?string $guestId): void {
    if (!$guestId || $guestId === $userId) return;
    try {
        $pdo->prepare("UPDATE elements SET user_id = ? WHERE user_id = ?")->execute([$userId, $guestId]);
        $pdo->prepare("UPDATE runs SET user_id = ? WHERE user_id = ?")->execute([$userId, $guestId]);
    } catch (Throwable $e) {
        // non-fatal
    }
}

function getPublicOriginUrl(): string {
    $proto = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        ? 'https'
        : 'http';
    $host = trim((string)($_SERVER['HTTP_HOST'] ?? 'flontmie.ticketplaster.com'));
    if ($host === '' || strpos($host, '127.0.0.1') !== false || strpos($host, 'localhost') !== false) {
        return 'https://flontmie.ticketplaster.com';
    }
    return $proto . '://' . $host;
}

