<?php
/**
 * SPACIX PHP Provider Service (fal.ai & Cloud API)
 */
class ProviderService {
    public static function getApiKey(): ?string {
        $key = getenv('FAL_KEY') ?: getenv('FAL_API_KEY');
        if (!$key) {
            $row = Database::fetchOne("SELECT api_key_enc FROM provider_credentials WHERE provider_id = 'fal' LIMIT 1");
            if ($row && !empty($row['api_key_enc'])) {
                $key = $row['api_key_enc'];
            }
        }
        return $key ?: null;
    }

    public static function submitGeneration(string $endpoint, array $inputPayload): array {
        $apiKey = self::getApiKey();
        if (!$apiKey) {
            throw new Exception("Fal.ai API key is not configured on the server.");
        }

        $url = "https://queue.fal.run/" . ltrim($endpoint, '/');
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($inputPayload));
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            "Authorization: Key " . $apiKey,
            "Content-Type: application/json",
            "Accept: application/json"
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode < 200 || $httpCode >= 300) {
            throw new Exception("Fal.ai submission failed (HTTP {$httpCode}): " . $response);
        }

        $data = json_decode($response, true);
        return $data ?: ['request_id' => 'req_' . uniqid(), 'status' => 'IN_QUEUE'];
    }
}
