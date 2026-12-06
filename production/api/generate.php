<?php
require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'POST';
$pdo = getDB();
if (!$pdo) sendJson(['success' => false, 'error' => 'Database unavailable'], 503);

$authUser = getAuthenticatedUser($pdo);
$body = ($method === 'POST') ? readJsonBody() : [];
$action = (string)($_GET['action'] ?? ($body['action'] ?? 'generate'));
$actorId = getActorScope($authUser, $body);

function makeUuidV4(): string {
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function getRunwareConfig(PDO $pdo): array {
    $apiKey = '';
    $baseUrl = 'https://api.runware.ai/v1';

    try {
        $stmt = $pdo->prepare("SELECT * FROM ai_providers WHERE id = 'runware' LIMIT 1");
        $stmt->execute();
        $prov = $stmt->fetch();
        if ($prov) {
            if (!empty($prov['base_url'])) $baseUrl = (string)$prov['base_url'];
            $apiKey = decryptSecret($pdo, $prov['api_key_enc'] ?? null);
        }
    } catch (Throwable $e) {
        // non-fatal
    }

    if ($apiKey === '') {
        $cfgPath = __DIR__ . '/config.php';
        if (file_exists($cfgPath)) {
            $cfg = require $cfgPath;
            if (!empty($cfg['runware_api_key'])) {
                $apiKey = trim((string)$cfg['runware_api_key']);
            }
        }
    }
    if ($apiKey === '') {
        $envKey = getenv('RUNWARE_API_KEY');
        if ($envKey) $apiKey = trim((string)$envKey);
    }

    return ['api_key' => $apiKey, 'base_url' => $baseUrl];
}

function callRunwareApi(string $baseUrl, string $apiKey, array $tasks, int $timeout = 45): array {
    $t0 = microtime(true);
    if (!function_exists('curl_init')) {
        return ['http_code' => 0, 'latency_ms' => 0, 'body' => null, 'error' => 'cURL extension unavailable'];
    }
    $ch = curl_init($baseUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($tasks, JSON_UNESCAPED_SLASHES),
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Accept: application/json',
            'Authorization: Bearer ' . $apiKey,
        ],
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $raw = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = (string)curl_error($ch);
    curl_close($ch);
    $latencyMs = (int)round((microtime(true) - $t0) * 1000);

    $decoded = is_string($raw) ? json_decode($raw, true) : null;
    return [
        'http_code' => $httpCode,
        'latency_ms' => $latencyMs,
        'body' => is_array($decoded) ? $decoded : null,
        'raw' => $raw,
        'error' => $curlErr,
    ];
}

function pinToRunwareStorage(string $baseUrl, string $apiKey, string $mediaSource): array {
    if ($mediaSource === '') return ['url' => '', 'uuid' => null];
    $resp = callRunwareApi($baseUrl, $apiKey, [[
        'taskType' => 'mediaStorage',
        'taskUUID' => makeUuidV4(),
        'operation' => 'upload',
        'media' => $mediaSource,
    ]], 25);
    $item = $resp['body']['data'][0] ?? null;
    if (is_array($item) && !empty($item['mediaURL'])) {
        return [
            'url' => (string)$item['mediaURL'],
            'uuid' => !empty($item['mediaUUID']) ? (string)$item['mediaUUID'] : null,
        ];
    }
    return ['url' => '', 'uuid' => null];
}

function mapToRunwareModel(string $requestedModel, string $type, string $appId): string {
    $m = trim($requestedModel);

    // Direct Runware AIR identifiers (contains colon + @)
    if ($m !== '' && strpos($m, ':') !== false && strpos($m, '@') !== false && strpos($m, 'fal:') !== 0) {
        return $m;
    }

    $aliases = [
        'fal:fal-ai/flux/schnell' => 'runware:100@1',
        'fal:fal-ai/flux/dev' => 'runware:101@1',
        'fal:fal-ai/flux-kontext/pro' => 'runware:400@2',
        'fal:fal-ai/flux-general/inpainting' => 'bfl:flux@erase',
        'fal:fal-ai/clarity-upscaler' => 'runware:500@1',
        'fal:fal-ai/birefnet/v2' => 'runware:112@5',
        'fal:fal-ai/image-preprocessors/depth-anything/v2' => 'runware:controlnet-preprocess@depth',
        'fal:fal-ai/ltx-video' => 'lightricks:ltx@2.5-pro',
        'fal:fal-ai/ltx-video-13b-distilled' => 'lightricks:ltx@2.5-fast',
        'fal:fal-ai/ltx-video-13b-distilled/image-to-video' => 'lightricks:ltx@2.5-pro',
        'fal:fal-ai/kling-video/v1.6/standard/image-to-video' => 'klingai:kling-video@3-standard',
        'fal:fal-ai/kling-video/v1.6/standard/text-to-video' => 'klingai:kling-video@3-standard',
        'fal:fal-ai/minimax/h3-video' => 'minimax:h3@highspeed',
        'fal:fal-ai/minimax/video-01' => 'minimax:h3@highspeed',
        'fal:fal-ai/minimax/video-01/image-to-video' => 'minimax:h3@highspeed',
        'fal:fal-ai/sync-lipsync' => 'klingai:avatar@2.0-standard',
        'fal:fal-ai/video-upscaler' => 'prunaai:p-video@upscale',
        'fal:fal-ai/birefnet/video' => 'lightricks:ltx@2.5-fast',
        'fal:fal-ai/minimax-music' => 'minimax:music@2.6',
        'fal:fal-ai/stable-audio' => 'mirelo:1@1',
        'fal:fal-ai/mmaudio-v2' => 'mirelo:1@1',
    ];
    if (isset($aliases[$m])) return $aliases[$m];

    // App-specific sensible defaults
    if ($appId === 'remove-bg') return 'runware:112@5';
    if ($appId === 'upscale') return 'runware:500@1';
    if ($appId === 'inpaint') return 'bfl:flux@erase';
    if ($appId === 'expand-image') return 'bfl:flux@outpainting';
    if ($appId === 'try-on' || $appId === 'outfit-swap') return 'bfl:flux@vto';
    if ($appId === 'sfx') return 'mirelo:1@1';
    if ($appId === 'music') return 'mirelo:1@1';
    if ($appId === 'talking' || $appId === 'speak' || $appId === 'dub') return 'klingai:avatar@2.0-standard';
    if ($appId === 'upscale-video') return 'prunaai:p-video@upscale';

    if ($type === 'audio') return 'mirelo:1@1';
    if ($type === 'video') return 'lightricks:ltx@2.5-pro';
    return 'runware:400@2';
}

function resolveDimensions(array $values): array {
    $w = isset($values['width']) && is_numeric($values['width']) ? (int)$values['width'] : 0;
    $h = isset($values['height']) && is_numeric($values['height']) ? (int)$values['height'] : 0;
    if ($w >= 256 && $h >= 256) {
        return [
            max(256, min(2048, (int)(round($w / 64) * 64))),
            max(256, min(2048, (int)(round($h / 64) * 64))),
        ];
    }
    $aspect = trim((string)($values['aspect'] ?? ($values['aspect_ratio'] ?? ($values['size'] ?? '1:1'))));
    if (preg_match('/(\d+(?:\.\d+)?)\s*[:x\/]\s*(\d+(?:\.\d+)?)/', $aspect, $m)) {
        $rw = (float)$m[1];
        $rh = (float)$m[2];
        if ($rw > $rh * 1.4) return [1344, 768];
        if ($rh > $rw * 1.4) return [768, 1344];
        if ($rw > $rh) return [1152, 896];
        if ($rh > $rw) return [896, 1152];
    }
    return [1024, 1024];
}

function logProviderUsage(PDO $pdo, string $providerId, string $model, ?string $userId, int $httpCode, int $latencyMs, bool $isError, ?string $errorMsg, int $credits): void {
    try {
        $pdo->prepare("UPDATE ai_providers SET last_latency_ms = ?, total_requests = total_requests + 1, total_errors = total_errors + ?, health_status = ?, last_checked_at = NOW() WHERE id = ?")
            ->execute([$latencyMs, $isError ? 1 : 0, $isError ? 'degraded' : 'healthy', $providerId]);
        $pdo->prepare("INSERT INTO provider_usage_logs (id, provider_id, model_key, user_id, status_code, latency_ms, is_error, error_message, cost_credits) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
            ->execute([makeId('pul'), $providerId, $model, $userId, $httpCode, $latencyMs, $isError ? 1 : 0, $errorMsg, $credits]);
    } catch (Throwable $e) {
        // non-fatal
    }
}

function chargeUserCredits(PDO $pdo, ?array $authUser, int $cost, string $model, string $runId): ?int {
    if (!$authUser || empty($authUser['id']) || $cost <= 0) return null;
    try {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("SELECT credits FROM users WHERE id = ? FOR UPDATE");
        $stmt->execute([$authUser['id']]);
        $cur = (int)$stmt->fetchColumn();
        if ($cur < $cost) {
            $pdo->rollBack();
            sendJson(['success' => false, 'error' => "Insufficient credits ($cur available, $cost required)."], 402);
        }
        $next = $cur - $cost;
        $pdo->prepare("UPDATE users SET credits = ? WHERE id = ?")->execute([$next, $authUser['id']]);
        $pdo->prepare("INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_type, reference_id) VALUES (?, ?, ?, ?, ?, 'run', ?)")
            ->execute([makeId('led'), $authUser['id'], -$cost, $next, "Generation via $model", $runId]);
        $pdo->commit();
        return $next;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return null;
    }
}

function resolvePromptFromPayload(array $body): string {
    if (!empty($body['prompt'])) return trim((string)$body['prompt']);
    $vals = is_array($body['values'] ?? null) ? $body['values'] : [];
    foreach (['prompt', 'positive_prompt', 'text', 'description', 'caption', 'instruction', 'scene'] as $k) {
        if (!empty($vals[$k]) && is_string($vals[$k])) return trim($vals[$k]);
    }
    foreach ($vals as $k => $v) {
        if (is_string($v) && strlen(trim($v)) > 4 && !in_array($k, ['aspect', 'size', 'format', 'camera', 'quality'], true)) {
            return trim($v);
        }
    }
    return '';
}

try {
    $rw = getRunwareConfig($pdo);
    $apiKey = $rw['api_key'];
    $baseUrl = $rw['base_url'];

    if ($apiKey === '') {
        sendJson(['success' => false, 'error' => 'Runware API key is not configured. Add it in Admin > AI Providers.'], 503);
    }

    // ---------------------------------------------------------
    // 1) Async Poll Endpoint (?action=status&taskUUID=...&run_id=...)
    // ---------------------------------------------------------
    if ($action === 'status' || ($method === 'GET' && !empty($_GET['taskUUID']))) {
        $taskUUID = trim((string)($_GET['taskUUID'] ?? ($body['taskUUID'] ?? '')));
        $runId = trim((string)($_GET['run_id'] ?? ($body['run_id'] ?? '')));
        if ($taskUUID === '') {
            sendJson(['success' => false, 'error' => 'taskUUID required'], 400);
        }

        $resp = callRunwareApi($baseUrl, $apiKey, [[
            'taskType' => 'getResponse',
            'taskUUID' => $taskUUID,
        ]], 20);

        $errors = $resp['body']['errors'] ?? [];
        if (!empty($errors)) {
            $errMsg = (string)($errors[0]['message'] ?? 'Runware task failed');
            if ($runId !== '') {
                $pdo->prepare("UPDATE runs SET status = 'Failed', error_message = ? WHERE id = ?")
                    ->execute([$errMsg, $runId]);
            }
            sendJson([
                'success' => false,
                'status' => 'failed',
                'run_id' => $runId,
                'taskUUID' => $taskUUID,
                'error' => $errMsg,
            ], 200);
        }

        $dataList = $resp['body']['data'] ?? [];
        $item = $dataList[0] ?? null;
        if (!$item || (isset($item['status']) && $item['status'] === 'processing')) {
            sendJson([
                'success' => true,
                'status' => 'running',
                'run_id' => $runId,
                'taskUUID' => $taskUUID,
            ]);
        }

        $rawUrl = (string)($item['videoURL'] ?? ($item['audioURL'] ?? ($item['imageURL'] ?? '')));
        $rawUuid = (string)($item['videoUUID'] ?? ($item['audioUUID'] ?? ($item['imageUUID'] ?? '')));
        if ($rawUrl === '') {
            sendJson([
                'success' => true,
                'status' => 'running',
                'run_id' => $runId,
                'taskUUID' => $taskUUID,
            ]);
        }

        // Pin to Runware Media Storage API for persistent CDN storage
        $pinned = pinToRunwareStorage($baseUrl, $apiKey, $rawUrl);
        $finalUrl = $pinned['url'] !== '' ? $pinned['url'] : $rawUrl;
        $finalUuid = $pinned['uuid'] ?: ($rawUuid ?: null);

        if ($runId !== '') {
            $pdo->prepare("UPDATE runs SET result_url = ?, media_uuid = ?, status = 'Completed' WHERE id = ?")
                ->execute([$finalUrl, $finalUuid, $runId]);
        }

        sendJson([
            'success' => true,
            'status' => 'succeeded',
            'run_id' => $runId,
            'taskUUID' => $taskUUID,
            'result_url' => $finalUrl,
            'media_uuid' => $finalUuid,
            'storage_type' => 'runware',
            'raw_url' => $rawUrl,
        ]);
    }

    if ($method !== 'POST') {
        sendJson(['success' => false, 'error' => 'Method not allowed'], 405);
    }

    // ---------------------------------------------------------
    // 2) Submit Generation Task via Runware API
    // ---------------------------------------------------------
    $appId = trim((string)($body['app_id'] ?? ($body['app'] ?? '')));
    $type = strtolower(trim((string)($body['type'] ?? 'image')));
    if (!in_array($type, ['image', 'video', 'audio'], true)) {
        $type = 'image';
    }
    $requestedModel = trim((string)($body['model_id'] ?? ($body['model'] ?? '')));
    $model = mapToRunwareModel($requestedModel, $type, $appId);

    // Infer type cleanly from AIR model if needed
    if (strpos($model, 'minimax:music') === 0 || strpos($model, 'minimax:speech') === 0 || strpos($model, 'mirelo:') === 0 || strpos($model, 'bytedance:seed-audio') === 0) {
        $type = 'audio';
    } elseif (strpos($model, 'lightricks:') === 0 || strpos($model, 'klingai:') === 0 || strpos($model, 'minimax:h3') === 0 || strpos($model, 'alibaba:wan') === 0 || strpos($model, 'prunaai:p-video') === 0) {
        $type = 'video';
    }

    $values = is_array($body['values'] ?? null) ? $body['values'] : [];
    $inputs = is_array($body['inputs'] ?? null) ? $body['inputs'] : [];
    $prompt = resolvePromptFromPayload($body);
    if ($prompt === '') {
        $prompt = $appId ? "High quality creative output for $appId" : "Cinematic high quality creative output";
    }
    if (!empty($values['camera']) && is_string($values['camera']) && $values['camera'] !== 'Static' && stripos($prompt, $values['camera']) === false) {
        $prompt .= ", camera movement: " . $values['camera'];
    }

    // Determine credit cost from ai_provider_models or defaults
    $cost = $type === 'video' ? 20 : ($type === 'audio' ? 8 : 4);
    try {
        $cStmt = $pdo->prepare("SELECT credit_cost FROM ai_provider_models WHERE provider_id = 'runware' AND model_key = ? LIMIT 1");
        $cStmt->execute([$model]);
        $dbCost = $cStmt->fetchColumn();
        if ($dbCost !== false) $cost = (int)$dbCost;
    } catch (Throwable $e) {
        // fallback default cost
    }

    $runId = !empty($body['run_id']) ? (string)$body['run_id'] : makeId('run');
    $taskUUID = makeUuidV4();

    // Prepare input media URLs (pin any data URLs such as painted masks via Runware mediaStorage)
    $imageInputs = [];
    $maskUrl = null;
    $videoInputs = [];
    $audioInputs = [];

    foreach ($inputs as $inp) {
        if (!is_array($inp) || empty($inp['url'])) continue;
        $u = trim((string)$inp['url']);
        $inpId = strtolower((string)($inp['id'] ?? ''));
        $inpType = strtolower((string)($inp['type'] ?? 'image'));

        if (strpos($u, 'data:') === 0) {
            $pinnedIn = pinToRunwareStorage($baseUrl, $apiKey, $u);
            if ($pinnedIn['url'] !== '') $u = $pinnedIn['url'];
        }

        if ($inpId === 'mask' || strpos($inpId, 'mask') !== false) {
            $maskUrl = $u;
        } elseif ($inpType === 'video') {
            $videoInputs[] = $u;
        } elseif ($inpType === 'audio') {
            $audioInputs[] = $u;
        } else {
            $imageInputs[] = $u;
        }
    }

    // Create initial Queued/Running row in MySQL immediately
    $metaToSave = [
        'app' => $appId,
        'app_id' => $appId,
        'values' => $values,
        'inputs' => $inputs,
        'preset' => $body['preset'] ?? null,
        'taskUUID' => $taskUUID,
    ];
    try {
        $pdo->prepare("
            INSERT INTO runs (id, user_id, app_id, type, provider_id, model, prompt, status, cost, metadata)
            VALUES (?, ?, ?, ?, 'runware', ?, ?, 'Running', ?, ?)
        ")->execute([
            $runId,
            $actorId,
            $appId ?: null,
            $type,
            $model,
            $prompt,
            $cost,
            json_encode($metaToSave, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        ]);
    } catch (Throwable $e) {
        // Fallback if migration hasn't added app_id yet
        $pdo->prepare("
            INSERT INTO runs (id, user_id, type, provider_id, model, prompt, status, cost, metadata)
            VALUES (?, ?, ?, 'runware', ?, ?, 'Running', ?, ?)
        ")->execute([
            $runId,
            $actorId,
            $type,
            $model,
            $prompt,
            $cost,
            json_encode($metaToSave, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        ]);
    }

    $seed = (isset($values['seed']) && is_numeric($values['seed']) && (int)$values['seed'] > 0)
        ? (int)$values['seed']
        : null;

    // Build Runware task payload
    $buildTask = function (string $targetModel) use ($taskUUID, $type, $prompt, $values, $imageInputs, $maskUrl, $videoInputs, $audioInputs, $seed, $appId): array {
        if ($targetModel === 'runware:112@5') {
            return [
                'taskType' => 'imageBackgroundRemoval',
                'taskUUID' => $taskUUID,
                'model' => $targetModel,
                'inputImage' => $imageInputs[0] ?? '',
                'outputType' => 'URL',
                'outputFormat' => 'PNG',
            ];
        }
        if ($targetModel === 'runware:500@1') {
            return [
                'taskType' => 'imageUpscale',
                'taskUUID' => $taskUUID,
                'model' => $targetModel,
                'inputImage' => $imageInputs[0] ?? '',
                'upscaleFactor' => 2,
                'outputType' => 'URL',
                'outputFormat' => 'PNG',
            ];
        }
        if ($type === 'audio') {
            $task = [
                'taskType' => 'audioInference',
                'taskUUID' => $taskUUID,
                'deliveryMethod' => 'async',
                'model' => $targetModel,
                'positivePrompt' => $prompt,
                'outputType' => 'URL',
            ];
            if ($targetModel === 'mirelo:1@1') {
                $dur = isset($values['duration']) && is_numeric($values['duration']) ? max(2, min(10, (int)$values['duration'])) : 6;
                $task['duration'] = $dur;
                if (!empty($videoInputs[0])) {
                    $task['inputs'] = ['video' => $videoInputs[0]];
                }
            } elseif (!empty($values['lyrics'])) {
                $task['settings'] = ['lyrics' => (string)$values['lyrics']];
            }
            return $task;
        }
        if ($type === 'video') {
            $dur = isset($values['duration']) && is_numeric($values['duration']) ? max(3, min(10, (int)$values['duration'])) : 5;
            $task = [
                'taskType' => 'videoInference',
                'taskUUID' => $taskUUID,
                'deliveryMethod' => 'async',
                'model' => $targetModel,
                'positivePrompt' => $prompt,
                'duration' => $dur,
            ];
            if (!empty($imageInputs)) {
                $frames = [];
                foreach (array_slice($imageInputs, 0, 2) as $idx => $imgUrl) {
                    $frames[] = ['image' => $imgUrl, 'frame' => $idx === 0 ? 'first' : 'last'];
                }
                $task['inputs'] = ['frameImages' => $frames];
                if (!empty($audioInputs[0]) && strpos($targetModel, 'avatar') !== false) {
                    $task['inputs']['audio'] = $audioInputs[0];
                }
            } elseif (strpos($targetModel, 'lightricks:') === 0) {
                [$vw, $vh] = resolveDimensions($values);
                $task['width'] = $vw >= $vh ? 1280 : 720;
                $task['height'] = $vw >= $vh ? 720 : 1280;
            }
            return $task;
        }

        // Image inference (sync)
        [$w, $h] = resolveDimensions($values);
        $task = [
            'taskType' => 'imageInference',
            'taskUUID' => $taskUUID,
            'model' => $targetModel,
            'positivePrompt' => $prompt,
            'width' => $w,
            'height' => $h,
            'outputType' => 'URL',
            'outputFormat' => 'PNG',
        ];
        if ($seed !== null) $task['seed'] = $seed;

        if (!empty($imageInputs)) {
            if ($maskUrl !== null) {
                $task['seedImage'] = $imageInputs[0];
                $task['maskImage'] = $maskUrl;
                $task['strength'] = 0.85;
            } elseif ($targetModel === 'runware:400@2' || $targetModel === 'bfl:flux@3-image-klein' || $targetModel === 'bfl:flux@3.1-image') {
                $task['inputs'] = ['referenceImages' => array_slice($imageInputs, 0, 4)];
            } else {
                $task['seedImage'] = $imageInputs[0];
                $task['strength'] = 0.78;
            }
        }
        return $task;
    };

    // Guard image utility tasks that require an input image
    if (($model === 'runware:112@5' || $model === 'runware:500@1') && empty($imageInputs)) {
        $pdo->prepare("UPDATE runs SET status = 'Failed', error_message = ? WHERE id = ?")
            ->execute(['Please upload an input image first.', $runId]);
        sendJson(['success' => false, 'error' => 'Please upload an input image first.', 'run_id' => $runId], 400);
    }

    $taskPayload = $buildTask($model);
    $resp = callRunwareApi($baseUrl, $apiKey, [$taskPayload], 45);
    $errors = $resp['body']['errors'] ?? [];

    // Automatic fallback for third-party image models to Runware native FLUX.2 Klein 9B / FLUX.1 Schnell if account balance is only for native Runware inference
    if (!empty($errors) && $type === 'image' && ($errors[0]['code'] ?? '') === 'thirdPartyInsufficientCredits') {
        $fallbackModel = !empty($imageInputs) && $maskUrl === null ? 'runware:400@2' : ($maskUrl !== null ? 'runware:101@1' : 'runware:400@2');
        if ($fallbackModel !== $model) {
            $model = $fallbackModel;
            $taskUUID = makeUuidV4();
            $taskPayload = $buildTask($model);
            $resp = callRunwareApi($baseUrl, $apiKey, [$taskPayload], 45);
            $errors = $resp['body']['errors'] ?? [];
            $pdo->prepare("UPDATE runs SET model = ? WHERE id = ?")->execute([$model, $runId]);
        }
    }

    if (!empty($errors) || ($resp['http_code'] >= 400 && empty($resp['body']['data']))) {
        $errCode = (string)($errors[0]['code'] ?? '');
        $errMsg = (string)($errors[0]['message'] ?? ($resp['error'] ?: ('Runware API HTTP ' . $resp['http_code'])));
        if ($errCode === 'videoInferenceInsufficientCredits' || $errCode === 'thirdPartyInsufficientCredits') {
            $errMsg = "Runware account requires >= \$5 wallet balance for this model ($model). Top up at my.runware.ai/wallet or select a native Runware model.";
        }
        $pdo->prepare("UPDATE runs SET status = 'Failed', error_message = ?, latency_ms = ? WHERE id = ?")
            ->execute([$errMsg, $resp['latency_ms'], $runId]);
        logProviderUsage($pdo, 'runware', $model, $actorId, $resp['http_code'], $resp['latency_ms'], true, $errMsg, 0);
        sendJson([
            'success' => false,
            'status' => 'failed',
            'run_id' => $runId,
            'error' => $errMsg,
            'code' => $errCode,
        ], ($errCode === 'videoInferenceInsufficientCredits' || $errCode === 'thirdPartyInsufficientCredits') ? 402 : 502);
    }

    $dataItem = $resp['body']['data'][0] ?? null;

    // Async job (audio / video): brief 2-second poll check, otherwise return running for client polling
    if ($type === 'audio' || $type === 'video') {
        usleep(1800000);
        $poll = callRunwareApi($baseUrl, $apiKey, [[
            'taskType' => 'getResponse',
            'taskUUID' => $taskUUID,
        ]], 20);
        $pollErr = $poll['body']['errors'] ?? [];
        if (!empty($pollErr)) {
            $errMsg = (string)($pollErr[0]['message'] ?? 'Async task failed');
            $pdo->prepare("UPDATE runs SET status = 'Failed', error_message = ? WHERE id = ?")->execute([$errMsg, $runId]);
            logProviderUsage($pdo, 'runware', $model, $actorId, $poll['http_code'], $poll['latency_ms'], true, $errMsg, 0);
            sendJson(['success' => false, 'status' => 'failed', 'run_id' => $runId, 'error' => $errMsg], 502);
        }
        $pItem = $poll['body']['data'][0] ?? null;
        $rawAsyncUrl = is_array($pItem) ? (string)($pItem['videoURL'] ?? ($pItem['audioURL'] ?? ($pItem['imageURL'] ?? ''))) : '';
        $rawAsyncUuid = is_array($pItem) ? (string)($pItem['videoUUID'] ?? ($pItem['audioUUID'] ?? ($pItem['imageUUID'] ?? ''))) : '';

        $creditsRemaining = chargeUserCredits($pdo, $authUser, $cost, $model, $runId);
        logProviderUsage($pdo, 'runware', $model, $actorId, 200, $resp['latency_ms'], false, null, $cost);

        if ($rawAsyncUrl !== '') {
            $pinned = pinToRunwareStorage($baseUrl, $apiKey, $rawAsyncUrl);
            $finalUrl = $pinned['url'] !== '' ? $pinned['url'] : $rawAsyncUrl;
            $finalUuid = $pinned['uuid'] ?: ($rawAsyncUuid ?: null);
            $pdo->prepare("UPDATE runs SET result_url = ?, media_uuid = ?, status = 'Completed', latency_ms = ? WHERE id = ?")
                ->execute([$finalUrl, $finalUuid, $resp['latency_ms'] + $poll['latency_ms'], $runId]);
            sendJson([
                'success' => true,
                'status' => 'succeeded',
                'run_id' => $runId,
                'taskUUID' => $taskUUID,
                'result_url' => $finalUrl,
                'media_uuid' => $finalUuid,
                'storage_type' => 'runware',
                'provider' => 'runware',
                'model' => $model,
                'type' => $type,
                'cost' => $cost,
                'credits_remaining' => $creditsRemaining,
            ]);
        }

        sendJson([
            'success' => true,
            'status' => 'running',
            'run_id' => $runId,
            'taskUUID' => $taskUUID,
            'provider' => 'runware',
            'model' => $model,
            'type' => $type,
            'cost' => $cost,
            'credits_remaining' => $creditsRemaining,
        ]);
    }

    // Synchronous image result
    $rawUrl = is_array($dataItem) ? (string)($dataItem['imageURL'] ?? ($dataItem['videoURL'] ?? ($dataItem['audioURL'] ?? ''))) : '';
    $rawUuid = is_array($dataItem) ? (string)($dataItem['imageUUID'] ?? ($dataItem['videoUUID'] ?? ($dataItem['audioUUID'] ?? ''))) : '';

    if ($rawUrl === '') {
        $errMsg = 'Runware did not return an output URL';
        $pdo->prepare("UPDATE runs SET status = 'Failed', error_message = ? WHERE id = ?")->execute([$errMsg, $runId]);
        logProviderUsage($pdo, 'runware', $model, $actorId, $resp['http_code'], $resp['latency_ms'], true, $errMsg, 0);
        sendJson(['success' => false, 'status' => 'failed', 'run_id' => $runId, 'error' => $errMsg], 502);
    }

    // Pin generated output to Runware Storage API so the URL is persistent in MySQL
    $pinned = pinToRunwareStorage($baseUrl, $apiKey, $rawUrl);
    $finalUrl = $pinned['url'] !== '' ? $pinned['url'] : $rawUrl;
    $finalUuid = $pinned['uuid'] ?: ($rawUuid ?: null);

    $creditsRemaining = chargeUserCredits($pdo, $authUser, $cost, $model, $runId);
    logProviderUsage($pdo, 'runware', $model, $actorId, 200, $resp['latency_ms'], false, null, $cost);

    $pdo->prepare("UPDATE runs SET result_url = ?, media_uuid = ?, status = 'Completed', latency_ms = ? WHERE id = ?")
        ->execute([$finalUrl, $finalUuid, $resp['latency_ms'], $runId]);

    sendJson([
        'success' => true,
        'status' => 'succeeded',
        'run_id' => $runId,
        'taskUUID' => $taskUUID,
        'result_url' => $finalUrl,
        'media_uuid' => $finalUuid,
        'raw_url' => $rawUrl,
        'storage_type' => 'runware',
        'provider' => 'runware',
        'model' => $model,
        'type' => $type,
        'prompt' => $prompt,
        'cost' => $cost,
        'credits_remaining' => $creditsRemaining,
        'latency_ms' => $resp['latency_ms'],
    ]);
} catch (Throwable $e) {
    sendJson(['success' => false, 'error' => 'Generation error: ' . $e->getMessage()], 500);
}
