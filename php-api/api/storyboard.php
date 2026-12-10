<?php
header('Content-Type: application/json');
require_once __DIR__ . '/db.php';
$pdo = getDB();
if (!$pdo) {
    echo json_encode(['success' => false, 'error' => 'Database connection failed']);
    exit();
}

try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS openslop_projects (
      id VARCHAR(255) PRIMARY KEY,
      user_id VARCHAR(255) NOT NULL,
      title VARCHAR(255) NOT NULL,
      script_content LONGTEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

    $pdo->exec("CREATE TABLE IF NOT EXISTS openslop_shots (
      id VARCHAR(255) PRIMARY KEY,
      project_id VARCHAR(255) NOT NULL,
      scene_number INT DEFAULT 1,
      shot_number INT DEFAULT 1,
      prompt TEXT,
      duration DECIMAL(5,2) DEFAULT 4.00,
      camera_angle VARCHAR(100),
      status VARCHAR(50) DEFAULT 'Storyboard',
      result_url LONGTEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_project (project_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
} catch (Throwable $e) {
    // non-fatal if tables already exist or insufficient privileges
}

$method = $_SERVER['REQUEST_METHOD'];
try {
    if ($method === 'GET') {
        $projectId = $_GET['project_id'] ?? '';
        if ($projectId) {
            $stmt = $pdo->prepare("SELECT * FROM openslop_shots WHERE project_id = ? ORDER BY scene_number, shot_number");
            $stmt->execute([$projectId]);
            echo json_encode($stmt->fetchAll());
        } else {
            $stmt = $pdo->query("SELECT * FROM openslop_projects ORDER BY created_at DESC");
            echo json_encode($stmt->fetchAll());
        }
    } elseif ($method === 'POST') {
        $data = json_decode(file_get_contents('php://input'), true);
        if (!is_array($data)) {
            echo json_encode(['success' => false, 'error' => 'Invalid JSON body']);
            exit();
        }
        $action = $data['action'] ?? 'shot';
        if ($action === 'project') {
            $id = $data['id'] ?? ('proj_' . uniqid());
            $userId = $data['user_id'] ?? 'u_admin';
            $title = $data['title'] ?? 'Untitled Storyboard';
            $script = $data['script_content'] ?? '';
            $stmt = $pdo->prepare("REPLACE INTO openslop_projects (id, user_id, title, script_content) VALUES (?, ?, ?, ?)");
            $stmt->execute([$id, $userId, $title, $script]);
            echo json_encode(['success' => true, 'id' => $id]);
        } else {
            $id = $data['id'] ?? ('shot_' . uniqid());
            $projectId = $data['project_id'] ?? '';
            if (!$projectId) {
                echo json_encode(['success' => false, 'error' => 'Missing project_id']);
                exit();
            }
            $sceneNum = (int)($data['scene_number'] ?? 1);
            $shotNum = (int)($data['shot_number'] ?? 1);
            $prompt = $data['prompt'] ?? '';
            $duration = (float)($data['duration'] ?? 4.0);
            $camera = $data['camera_angle'] ?? 'Wide Shot';
            $status = $data['status'] ?? 'Storyboard';
            $resultUrl = $data['result_url'] ?? '';

            $stmt = $pdo->prepare("REPLACE INTO openslop_shots (id, project_id, scene_number, shot_number, prompt, duration, camera_angle, status, result_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$id, $projectId, $sceneNum, $shotNum, $prompt, $duration, $camera, $status, $resultUrl]);
            echo json_encode(['success' => true, 'id' => $id]);
        }
    }
} catch (Throwable $e) {
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
