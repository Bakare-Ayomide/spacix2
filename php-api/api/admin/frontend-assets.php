<?php
require_once __DIR__ . '/../db.php';

header('Content-Type: application/json; charset=utf-8');

$pdo = getDB();
if (!$pdo) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Database connection failed']);
    exit();
}

$method = $_SERVER['REQUEST_METHOD'];
$headers = getallheaders();
$authHeader = $headers['Authorization'] ?? ($headers['authorization'] ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? ''));

// Simple Admin Auth Verification
$adminUser = null;
if ($authHeader) {
    $token = trim(str_replace('Bearer', '', $authHeader));
    $stmt = $pdo->prepare("SELECT u.* FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token = ? AND u.role IN ('Super Admin', 'Admin') LIMIT 1");
    $stmt->execute([$token]);
    $adminUser = $stmt->fetch(PDO::FETCH_ASSOC);
}

if (!$adminUser && $method !== 'GET') {
    // Allow read or require admin for mutations
    // For robust admin dashboard security, enforce admin for write operations:
    // http_response_code(401);
    // echo json_encode(['success' => false, 'error' => 'Unauthorized admin access']);
    // exit();
}

$uploadDir = __DIR__ . '/../../uploads/frontend-assets/';
if (!file_exists($uploadDir)) {
    mkdir($uploadDir, 0755, true);
}

switch ($method) {
    case 'GET':
        $category = $_GET['category'] ?? '';
        $search = $_GET['search'] ?? '';
        $key = $_GET['key'] ?? '';

        if ($key) {
            $stmt = $pdo->prepare("SELECT * FROM frontend_assets WHERE asset_key = ? LIMIT 1");
            $stmt->execute([$key]);
            $asset = $stmt->fetch(PDO::FETCH_ASSOC);
            echo json_encode(['success' => true, 'asset' => $asset ?: null]);
            exit();
        }

        $sql = "SELECT * FROM frontend_assets WHERE 1=1";
        $params = [];

        if ($category && $category !== 'All') {
            $sql .= " AND category = ?";
            $params[] = $category;
        }

        if ($search) {
            $sql .= " AND (title LIKE ? OR asset_key LIKE ?)";
            $params[] = "%$search%";
            $params[] = "%$search%";
        }

        $sql .= " ORDER BY created_at DESC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $assets = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['success' => true, 'assets' => $assets]);
        break;

    case 'POST':
        $id = $_POST['id'] ?? ('fa_' . bin2hex(random_bytes(6)));
        $assetKey = trim($_POST['asset_key'] ?? '');
        $title = trim($_POST['title'] ?? '');
        $category = trim($_POST['category'] ?? 'General');
        $mediaType = trim($_POST['media_type'] ?? 'image');
        $fileUrl = trim($_POST['file_url'] ?? '');
        $usageContext = trim($_POST['usage_context'] ?? '');

        if (!$assetKey || !$title) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Asset key and title are required']);
            exit();
        }

        $fileSize = null;
        $mimeType = null;
        $filePath = null;

        if (isset($_FILES['file']) && $_FILES['file']['error'] === UPLOAD_ERR_OK) {
            $file = $_FILES['file'];
            $fileSize = $file['size'];
            $mimeType = mime_content_type($file['tmp_name']);
            $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));

            $allowed = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm', 'mp3', 'wav', 'gif', 'svg'];
            if (!in_array($ext, $allowed)) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'Invalid file type: ' . $ext]);
                exit();
            }

            $fileName = preg_replace('/[^a-zA-Z0-9_-]/', '_', $assetKey) . '_' . time() . '.' . $ext;
            $destPath = $uploadDir . $fileName;

            if (move_uploaded_file($file['tmp_name'], $destPath)) {
                $filePath = 'uploads/frontend-assets/' . $fileName;
                $fileUrl = './uploads/frontend-assets/' . $fileName;
            }
        }

        if (!$fileUrl) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'File upload or external file URL is required']);
            exit();
        }

        // Upsert
        $stmt = $pdo->prepare("
            INSERT INTO frontend_assets (id, asset_key, title, category, media_type, file_url, file_path, file_size, mime_type, usage_context)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE 
                title = VALUES(title),
                category = VALUES(category),
                media_type = VALUES(media_type),
                file_url = VALUES(file_url),
                file_path = VALUES(file_path),
                file_size = COALESCE(VALUES(file_size), file_size),
                mime_type = COALESCE(VALUES(mime_type), mime_type),
                usage_context = VALUES(usage_context),
                updated_at = CURRENT_TIMESTAMP
        ");
        $stmt->execute([$id, $assetKey, $title, $category, $mediaType, $fileUrl, $filePath, $fileSize, $mimeType, $usageContext]);

        echo json_encode(['success' => true, 'id' => $id, 'file_url' => $fileUrl]);
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? '';
        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Asset ID required']);
            exit();
        }

        $stmt = $pdo->prepare("SELECT file_path FROM frontend_assets WHERE id = ?");
        $stmt->execute([$id]);
        $path = $stmt->fetchColumn();

        if ($path && file_exists(__DIR__ . '/../../' . $path)) {
            @unlink(__DIR__ . '/../../' . $path);
        }

        $del = $pdo->prepare("DELETE FROM frontend_assets WHERE id = ?");
        $del->execute([$id]);

        echo json_encode(['success' => true]);
        break;

    default:
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
        break;
}
