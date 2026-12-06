<?php
require_once __DIR__ . '/../db.php';
$auth = requireAdmin('providers');
$pdo = $auth['pdo'];
$adminUser = $auth['user'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function formatProviderRow(PDO $pdo, array $row): array {
    $plain = decryptSecret($pdo, $row['api_key_enc'] ?? null);
    return [
        'id' => $row['id'],
        'name' => $row['name'],
        'slug' => $row['slug'],
        'provider_type' => $row['provider_type'],
        'base_url' => $row['base_url'],
        'has_api_key' => $plain !== '',
        'masked_api_key' => maskSecret($plain),
        'auth_header' => $row['auth_header'],
        'auth_prefix' => $row['auth_prefix'],
        'health_check_path' => $row['health_check_path'],
        'models' => $row['models_json'] ? json_decode($row['models_json'], true) : [],
        'pricing' => $row['pricing_json'] ? json_decode($row['pricing_json'], true) : new stdClass(),
        'fallback_provider_id' => $row['fallback_provider_id'],
        'priority' => (int)$row['priority'],
        'is_enabled' => (bool)$row['is_enabled'],
        'health_status' => $row['health_status'],
        'last_latency_ms' => $row['last_latency_ms'] !== null ? (int)$row['last_latency_ms'] : null,
        'total_requests' => (int)$row['total_requests'],
        'total_errors' => (int)$row['total_errors'],
        'last_checked_at' => $row['last_checked_at'],
        'updated_at' => $row['updated_at']
    ];
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query("SELECT * FROM ai_providers ORDER BY priority ASC, name ASC")->fetchAll();
        $providers = array_map(function ($r) use ($pdo) {
            return formatProviderRow($pdo, $r);
        }, $rows);

        $models = $pdo->query("SELECT * FROM ai_provider_models ORDER BY provider_id ASC, display_name ASC")->fetchAll();
        $logs = $pdo->query("SELECT * FROM provider_usage_logs ORDER BY created_at DESC LIMIT 40")->fetchAll();

        sendJson([
            'providers' => $providers,
            'provider_models' => $models,
            'usage_logs' => $logs
        ]);
    }

    $data = readJsonBody();

    if ($method === 'POST' || $method === 'PUT' || $method === 'PATCH') {
        $action = (string)($data['action'] ?? '');

        if ($action === 'test') {
            $id = trim((string)($data['id'] ?? ''));
            if ($id === '') sendJson(['error' => 'Provider id required'], 400);

            $stmt = $pdo->prepare("SELECT * FROM ai_providers WHERE id = ? LIMIT 1");
            $stmt->execute([$id]);
            $prov = $stmt->fetch();
            if (!$prov) sendJson(['error' => 'Provider not found'], 404);

            $apiKey = decryptSecret($pdo, $prov['api_key_enc'] ?? null);
            $url = rtrim((string)$prov['base_url'], '/') . (string)($prov['health_check_path'] ?? '');
            $parsed = parse_url($url);
            if (!$parsed || empty($parsed['scheme']) || !in_array(strtolower($parsed['scheme']), ['http', 'https'], true)) {
                sendJson(['error' => 'Invalid provider URL scheme'], 400);
            }

            $t0 = microtime(true);
            $httpCode = 0;
            $curlErr = '';
            $respBody = '';

            if (function_exists('curl_init')) {
                $ch = curl_init($url);
                $headers = ['Accept: application/json'];
                $isRunware = ($id === 'runware' || strtolower((string)($prov['slug'] ?? '')) === 'runware' || stripos($url, 'api.runware.ai') !== false);

                if ($isRunware) {
                    $headers[] = 'Content-Type: application/json';
                    $payload = json_encode([
                        ['taskType' => 'authentication', 'apiKey' => $apiKey]
                    ]);
                    curl_setopt_array($ch, [
                        CURLOPT_RETURNTRANSFER => true,
                        CURLOPT_POST => true,
                        CURLOPT_POSTFIELDS => $payload,
                        CURLOPT_TIMEOUT => 8,
                        CURLOPT_CONNECTTIMEOUT => 4,
                        CURLOPT_HTTPHEADER => $headers,
                        CURLOPT_SSL_VERIFYPEER => true,
                    ]);
                } else {
                    if ($apiKey !== '') {
                        $headers[] = ($prov['auth_header'] ?: 'Authorization') . ': ' . ($prov['auth_prefix'] ?? 'Bearer ') . $apiKey;
                    }
                    curl_setopt_array($ch, [
                        CURLOPT_RETURNTRANSFER => true,
                        CURLOPT_TIMEOUT => 6,
                        CURLOPT_CONNECTTIMEOUT => 4,
                        CURLOPT_HTTPHEADER => $headers,
                        CURLOPT_NOBODY => false,
                        CURLOPT_SSL_VERIFYPEER => true,
                    ]);
                }
                $respBody = (string)curl_exec($ch);
                $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
                $curlErr = (string)curl_error($ch);
                curl_close($ch);
            } else {
                $curlErr = 'cURL extension unavailable on host';
            }

            $latencyMs = (int)round((microtime(true) - $t0) * 1000);
            $reachable = $httpCode >= 200 && $httpCode < 500;
            $statusLabel = $reachable ? ($apiKey === '' ? 'reachable_no_key' : ($httpCode < 400 ? 'healthy' : 'auth_error_' . $httpCode)) : 'unreachable';
            if ($statusLabel === 'healthy' && $respBody !== '') {
                $dec = json_decode($respBody, true);
                if (is_array($dec) && !empty($dec['errors'])) {
                    $statusLabel = 'auth_error_' . ($httpCode ?: 401);
                }
            }

            $pdo->prepare("UPDATE ai_providers SET health_status = ?, last_latency_ms = ?, total_requests = total_requests + 1, total_errors = total_errors + ?, last_checked_at = NOW() WHERE id = ?")
                ->execute([$statusLabel, $latencyMs, $reachable ? 0 : 1, $id]);

            $pdo->prepare("INSERT INTO provider_usage_logs (id, provider_id, model_key, user_id, status_code, latency_ms, is_error, error_message) VALUES (?, ?, 'health_check', ?, ?, ?, ?, ?)")
                ->execute([makeId('pul'), $id, $adminUser['id'], $httpCode, $latencyMs, $reachable ? 0 : 1, $curlErr ?: null]);

            logAdminAction($pdo, $adminUser, 'provider.test', 'provider', $id, ['status' => $statusLabel, 'http_code' => $httpCode, 'latency_ms' => $latencyMs]);

            sendJson([
                'success' => true,
                'health_status' => $statusLabel,
                'http_code' => $httpCode,
                'latency_ms' => $latencyMs,
                'has_api_key' => $apiKey !== '',
                'error' => $curlErr ?: null
            ]);
        }

        if ($action === 'save_model') {
            $mId = trim((string)($data['id'] ?? '')) ?: makeId('mdl');
            $providerId = trim((string)($data['provider_id'] ?? ''));
            $modelKey = trim((string)($data['model_key'] ?? ''));
            $displayName = trim((string)($data['display_name'] ?? $modelKey));
            $category = trim((string)($data['category'] ?? 'image'));
            $creditCost = max(0, (int)($data['credit_cost'] ?? 5));
            $isEnabled = isset($data['is_enabled']) ? (!empty($data['is_enabled']) ? 1 : 0) : 1;
            if ($providerId === '' || $modelKey === '') sendJson(['error' => 'provider_id and model_key required'], 400);

            $pdo->prepare("REPLACE INTO ai_provider_models (id, provider_id, model_key, display_name, category, credit_cost, is_enabled) VALUES (?, ?, ?, ?, ?, ?, ?)")
                ->execute([$mId, $providerId, $modelKey, $displayName, $category, $creditCost, $isEnabled]);
            logAdminAction($pdo, $adminUser, 'provider.model_save', 'ai_provider_models', $mId, ['model_key' => $modelKey, 'credit_cost' => $creditCost]);
            sendJson(['success' => true, 'id' => $mId]);
        }

        // Create or Update AI Provider (never expose plaintext key in response)
        $rawId = trim((string)($data['id'] ?? ''));
        $name = trim((string)($data['name'] ?? ''));
        $slug = trim((string)($data['slug'] ?? ''));
        $baseUrl = trim((string)($data['base_url'] ?? ''));
        if ($name === '' || $baseUrl === '') sendJson(['error' => 'Provider name and base_url are required'], 400);

        if ($slug === '') {
            $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $name));
            $slug = trim($slug, '-');
        }
        $id = $rawId !== '' ? $rawId : $slug;

        $existingStmt = $pdo->prepare("SELECT * FROM ai_providers WHERE id = ? LIMIT 1");
        $existingStmt->execute([$id]);
        $existing = $existingStmt->fetch();

        $encKey = $existing ? ($existing['api_key_enc'] ?? null) : null;
        if (!empty($data['clear_api_key'])) {
            $encKey = null;
        } elseif (!empty($data['api_key']) && trim((string)$data['api_key']) !== '') {
            $encKey = encryptSecret($pdo, trim((string)$data['api_key']));
        }

        $modelsJson = isset($data['models']) ? json_encode($data['models']) : ($existing['models_json'] ?? '[]');
        $pricingJson = isset($data['pricing']) ? json_encode($data['pricing']) : ($existing['pricing_json'] ?? '{}');
        $providerType = trim((string)($data['provider_type'] ?? ($existing['provider_type'] ?? 'multimodal')));
        $authHeader = trim((string)($data['auth_header'] ?? ($existing['auth_header'] ?? 'Authorization')));
        $authPrefix = (string)($data['auth_prefix'] ?? ($existing['auth_prefix'] ?? 'Bearer '));
        $healthCheckPath = trim((string)($data['health_check_path'] ?? ($existing['health_check_path'] ?? '')));
        $fallbackId = array_key_exists('fallback_provider_id', $data) ? ($data['fallback_provider_id'] ?: null) : ($existing['fallback_provider_id'] ?? null);
        $priority = isset($data['priority']) ? (int)$data['priority'] : (int)($existing['priority'] ?? 10);
        $isEnabled = array_key_exists('is_enabled', $data) ? (!empty($data['is_enabled']) ? 1 : 0) : (int)($existing['is_enabled'] ?? 1);

        if ($existing) {
            $pdo->prepare("
                UPDATE ai_providers
                SET name = ?, provider_type = ?, base_url = ?, api_key_enc = ?, auth_header = ?, auth_prefix = ?,
                    health_check_path = ?, models_json = ?, pricing_json = ?, fallback_provider_id = ?, priority = ?, is_enabled = ?
                WHERE id = ?
            ")->execute([
                $name, $providerType, $baseUrl, $encKey, $authHeader, $authPrefix,
                $healthCheckPath, $modelsJson, $pricingJson, $fallbackId, $priority, $isEnabled, $id
            ]);
            logAdminAction($pdo, $adminUser, 'provider.update', 'provider', $id, ['name' => $name, 'is_enabled' => $isEnabled]);
        } else {
            $pdo->prepare("
                INSERT INTO ai_providers (id, name, slug, provider_type, base_url, api_key_enc, auth_header, auth_prefix, health_check_path, models_json, pricing_json, fallback_provider_id, priority, is_enabled)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ")->execute([
                $id, $name, $slug, $providerType, $baseUrl, $encKey, $authHeader, $authPrefix,
                $healthCheckPath, $modelsJson, $pricingJson, $fallbackId, $priority, $isEnabled
            ]);
            logAdminAction($pdo, $adminUser, 'provider.create', 'provider', $id, ['name' => $name, 'base_url' => $baseUrl]);
        }

        $fresh = $pdo->prepare("SELECT * FROM ai_providers WHERE id = ?");
        $fresh->execute([$id]);
        sendJson(['success' => true, 'provider' => formatProviderRow($pdo, $fresh->fetch())]);
    }

    if ($method === 'DELETE') {
        $id = trim((string)($_GET['id'] ?? ($data['id'] ?? '')));
        if ($id === '') sendJson(['error' => 'Provider id required'], 400);
        $pdo->prepare("DELETE FROM ai_providers WHERE id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM ai_provider_models WHERE provider_id = ?")->execute([$id]);
        logAdminAction($pdo, $adminUser, 'provider.delete', 'provider', $id);
        sendJson(['success' => true]);
    }

    sendJson(['error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    sendJson(['error' => $e->getMessage()], 500);
}
