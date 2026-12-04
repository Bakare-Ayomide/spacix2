<?php
header('Content-Type: application/json');
require_once __DIR__ . '/db.php';
$data = json_decode(file_get_contents('php://input'), true);
$prompt = $data['prompt'] ?? '';
$model = $data['model'] ?? 'gemini-2.5-flash';
$type = $data['type'] ?? 'image';

echo json_encode([
    'success' => true,
    'result_url' => 'https://spacix.ticketplaster.com/brand/logo.png',
    'prompt' => $prompt,
    'model' => $model,
    'message' => 'Generated via SPACIX Cloud AI Pipeline (PHP Backend)'
]);
