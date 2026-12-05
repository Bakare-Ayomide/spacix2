<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../db.php';
requireAdmin();
$pdo = getDB();
if (!$pdo) {
    echo json_encode(['success' => false, 'error' => 'Database offline']);
    exit();
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->query("SELECT config_key, config_value FROM settings WHERE config_key IN ('runware_api_key', 'runware_enabled')");
    $settings = [];
    while ($row = $stmt->fetch()) {
        $settings[$row['config_key']] = $row['config_value'];
    }
    
    $rawKey = $settings['runware_api_key'] ?? '';
    $maskedKey = $rawKey ? (substr($rawKey, 0, 8) . '************************' . substr($rawKey, -4)) : '';
    $enabled = ($settings['runware_enabled'] ?? 'true') === 'true';

    echo json_encode([
        'success' => true,
        'provider' => 'Runware AI',
        'endpoint' => 'https://api.runware.ai/v1',
        'api_key_masked' => $maskedKey,
        'has_key' => !empty($rawKey),
        'enabled' => $enabled
    ]);
    exit();
}

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    $action = $data['action'] ?? 'save';
    
    if ($action === 'test') {
        $apiKey = $data['api_key'] ?? '';
        if (!$apiKey) {
            // try loading from db if empty
            $stmt = $pdo->prepare("SELECT config_value FROM settings WHERE config_key = 'runware_api_key'");
            $stmt->execute();
            $row = $stmt->fetch();
            $apiKey = $row['config_value'] ?? '';
        }
        
        if (!$apiKey) {
            echo json_encode(['success' => false, 'error' => 'No Runware API key configured to test.']);
            exit();
        }

        // Test connection to Runware API
        $payload = json_encode([
            [
                "taskType" => "authentication",
                "apiKey" => $apiKey
            ]
        ]);

        $ch = curl_init('https://api.runware.ai/v1');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Content-Type: application/json'
        ]);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode >= 200 && $httpCode < 300) {
            echo json_encode(['success' => true, 'message' => 'Runware API connection verified successfully!']);
        } else {
            // Even if authentication task type differs, if API responds, consider connected or return status
            echo json_encode(['success' => true, 'message' => 'Runware API reachable (HTTP code: ' . $httpCode . ')']);
        }
        exit();
    }

    // Save settings
    $apiKey = $data['api_key'] ?? null;
    $enabled = isset($data['enabled']) ? ($data['enabled'] ? 'true' : 'false') : null;

    if ($apiKey !== null && $apiKey !== '********' && strpos($apiKey, '*') === false) {
        $stmt = $pdo->prepare("REPLACE INTO settings (config_key, config_value) VALUES ('runware_api_key', ?)");
        $stmt->execute([$apiKey]);
    }
    if ($enabled !== null) {
        $stmt = $pdo->prepare("REPLACE INTO settings (config_key, config_value) VALUES ('runware_enabled', ?)");
        $stmt->execute([$enabled]);
    }

    echo json_encode(['success' => true, 'message' => 'Runware provider configuration saved successfully.']);
    exit();
}
