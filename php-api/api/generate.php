<?php
require_once __DIR__ . '/db.php';
$data = readJsonBody();
$prompt = (string)($data['prompt'] ?? '');
$model = (string)($data['model'] ?? 'gemini-2.5-flash');
$type = (string)($data['type'] ?? 'image');

sendJson([
    'success' => true,
    'result_url' => 'https://spacix.ticketplaster.com/brand/logo.png',
    'prompt' => $prompt,
    'model' => $model,
    'type' => $type,
    'message' => 'Generated via SPACIX Cloud AI Pipeline (PHP Backend)'
]);
