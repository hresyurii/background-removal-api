<?php

namespace Hres;

/**
 * HRES API client: background removal, white backgrounds, Amazon main images and AI scenes.
 *
 *   $client = new Hres\Client('hres_...');            // or set HRES_API_KEY
 *   $client->removeBackground('photo.jpg')->save('no-bg.png');
 *   $client->whiteBackground('photo.jpg')->save('white.jpg');
 *   $client->scene('photo.jpg')->save('scene.png');
 *
 * Docs: https://api.hresyurii.com  -  API keys: https://api.hresyurii.com/keys
 */
class Client
{
    public const VERSION = '1.0.0';
    public const API_URL = 'https://api.hresyurii.com';

    private const FINAL_STATUSES = ['succeeded', 'failed', 'canceled', 'expired'];
    private const INLINE_LIMIT = 8388608; // larger files go as multipart

    /** @var string */
    private $apiKey;
    /** @var string */
    private $baseUrl;
    /** @var int */
    private $timeout;
    /** @var int */
    private $maxRetries;

    public function __construct(?string $apiKey = null, string $baseUrl = self::API_URL, int $timeout = 120, int $maxRetries = 2)
    {
        $apiKey = $apiKey ?: (getenv('HRES_API_KEY') ?: '');
        if ($apiKey === '') {
            throw new HresException('no API key: pass it or set HRES_API_KEY (get one at https://api.hresyurii.com/keys)');
        }
        $this->apiKey = $apiKey;
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->timeout = $timeout;
        $this->maxRetries = $maxRetries;
    }

    /**
     * Remove the background (remove.bg-compatible v1). 1 credit per photo.
     *
     * @param string $image  a file path or an http(s) URL
     * @param array  $params remove.bg parameters: size (default "auto"), format, bg_color, crop, crop_margin, ...
     */
    public function removeBackground(string $image, array $params = []): Result
    {
        $fields = [];
        foreach ($params + ['size' => 'auto'] as $key => $value) {
            if ($value === null) {
                continue;
            }
            if ($key === 'bg_image_file') {
                $fields[$key] = $this->file($value);
                continue;
            }
            $fields[$key] = is_bool($value) ? ($value ? 'true' : 'false') : (string) $value;
        }
        if (self::isUrl($image)) {
            $fields['image_url'] = $image;
        } else {
            $fields['image_file'] = $this->file($image);
        }
        [$headers, $body] = $this->request('POST', '/v1.0/removebg', ['multipart' => $fields]);
        $charged = (float) ($headers['x-credits-charged'] ?? 0);

        return new Result(
            $body,
            $headers['content-type'] ?? 'image/png',
            isset($headers['x-width']) ? (int) $headers['x-width'] : null,
            isset($headers['x-height']) ? (int) $headers['x-height'] : null,
            $charged,
            $charged === 0.0
        );
    }

    /**
     * Create a v2 job. Options: params, job_id, upload_id, webhook_url, metadata, idempotency_key, wait (seconds).
     */
    public function createJob(string $op, ?string $image = null, array $options = []): array
    {
        $extra = [];
        foreach (['params', 'webhook_url', 'metadata'] as $name) {
            if (!empty($options[$name])) {
                $extra[$name] = $options[$name];
            }
        }
        $headers = ['Idempotency-Key: ' . ($options['idempotency_key'] ?? bin2hex(random_bytes(16)))];
        $path = '/v2/jobs' . (!empty($options['wait']) ? '?wait=' . (int) $options['wait'] : '');

        if (!empty($options['job_id'])) {
            $input = ['job_id' => $options['job_id']];
        } elseif (!empty($options['upload_id'])) {
            $input = ['upload_id' => $options['upload_id']];
        } elseif ($image !== null && self::isUrl($image)) {
            $input = ['image_url' => $image];
        } else {
            $file = $this->file((string) $image);
            if (filesize((string) $image) > self::INLINE_LIMIT) {
                $fields = ['op' => $op, 'image_file' => $file];
                foreach ($extra as $name => $value) {
                    $fields[$name] = is_string($value) ? $value : json_encode($value);
                }

                return $this->json('POST', $path, ['multipart' => $fields, 'headers' => $headers]);
            }
            $input = ['image_file_b64' => base64_encode((string) file_get_contents((string) $image))];
        }

        return $this->json('POST', $path, ['json' => $extra + ['op' => $op, 'input' => $input], 'headers' => $headers]);
    }

    public function getJob(string $jobId, int $wait = 0): array
    {
        return $this->json('GET', '/v2/jobs/' . rawurlencode($jobId) . ($wait ? '?wait=' . $wait : ''));
    }

    /** Create a job, wait until it ends and download its result. Failed jobs are not charged. */
    public function run(string $op, ?string $image = null, array $options = [], int $waitTimeout = 600): Result
    {
        $deadline = time() + $waitTimeout;
        $wait = max(1, min(60, $this->timeout - 10));
        $job = $this->createJob($op, $image, $options + ['wait' => $wait]);
        while (!in_array($job['status'], self::FINAL_STATUSES, true)) {
            if (time() > $deadline) {
                throw new HresException("job {$job['id']} is still {$job['status']}; read it later with getJob()", 'wait_timeout', 0, $job);
            }
            $job = $this->getJob($job['id'], min(30, $wait));
        }
        if ($job['status'] !== 'succeeded') {
            $error = $job['error'] ?? [];
            $code = $error['code'] ?? $job['status'];
            throw new HresException($code . ': ' . ($error['title'] ?? 'The job did not succeed') . ' ' . ($error['detail'] ?? ''), $code, 0, $job);
        }
        $item = $job['results'][0];
        [$headers, $body] = $this->request('GET', "/v2/jobs/{$job['id']}/results/0");

        return new Result(
            $body,
            $item['content_type'] ?? ($headers['content-type'] ?? ''),
            $item['width'] ?? null,
            $item['height'] ?? null,
            (float) ($job['credits']['charged'] ?? 0),
            (bool) ($job['credits']['free'] ?? false),
            $job
        );
    }

    /** The product on pure white at the photo's full size (up to 10 MP). 1 credit, JPEG. */
    public function whiteBackground(string $image): Result
    {
        return $this->run('white_background', $image);
    }

    /** Amazon main image: square, at least 1600 px, product about 85 % on pure white. 2 credits. */
    public function amazonMainImage(string $image, bool $shadow = false): Result
    {
        return $this->run('amazon_main_image', $image, $shadow ? ['params' => ['shadow' => true]] : []);
    }

    /** The product in a catalogue scene (see scenes()) or "auto". 8 credits, 1024 px PNG. */
    public function scene(string $image, string $sceneId = 'auto'): Result
    {
        return $this->run('scene', $image, ['params' => ['scene_id' => $sceneId]]);
    }

    /** The product in a scene you describe (3-240 characters). 8 credits, 1024 px PNG. */
    public function sceneText(string $image, string $prompt): Result
    {
        return $this->run('scene_text', $image, ['params' => ['prompt' => $prompt]]);
    }

    public function account(): array
    {
        return $this->json('GET', '/v2/account');
    }

    public function operations(): array
    {
        return $this->json('GET', '/v2/operations');
    }

    public function scenes(): array
    {
        return $this->json('GET', '/v2/scenes');
    }

    private static function isUrl(string $value): bool
    {
        return (bool) preg_match('#^https?://#i', $value);
    }

    private function file(string $path): \CURLFile
    {
        if (!is_file($path) || !is_readable($path)) {
            throw new HresException("file not found or not readable: {$path}", 'missing_source');
        }

        return new \CURLFile($path, 'application/octet-stream', basename($path));
    }

    private function json(string $method, string $path, array $options = []): array
    {
        [, $body] = $this->request($method, $path, $options);

        return (array) json_decode($body, true);
    }

    /** @return array{0: array<string,string>, 1: string} response headers (lower-case names) and body */
    private function request(string $method, string $path, array $options = []): array
    {
        $headers = array_merge(['X-Api-Key: ' . $this->apiKey, 'Expect:'], $options['headers'] ?? []);
        $body = $options['multipart'] ?? null;
        if (isset($options['json'])) {
            $headers[] = 'Content-Type: application/json';
            $body = json_encode($options['json']);
        }
        for ($attempt = 0; ; $attempt++) {
            $received = [];
            $curl = curl_init($this->baseUrl . $path);
            curl_setopt_array($curl, [
                CURLOPT_CUSTOMREQUEST => $method,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_USERAGENT => 'hres-php/' . self::VERSION . ' (+https://github.com/hresyurii/background-removal-api)',
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_CONNECTTIMEOUT => 20,
                CURLOPT_TIMEOUT => $this->timeout,
                CURLOPT_HEADERFUNCTION => function ($curl, $line) use (&$received) {
                    $parts = explode(':', $line, 2);
                    if (count($parts) === 2) {
                        $received[strtolower(trim($parts[0]))] = trim($parts[1]);
                    }

                    return strlen($line);
                },
            ]);
            if ($body !== null) {
                curl_setopt($curl, CURLOPT_POSTFIELDS, $body);
            }
            $response = curl_exec($curl);
            $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
            $problem = curl_error($curl);
            if (PHP_VERSION_ID < 80000) {
                curl_close($curl);
            }
            if ($response === false) {
                throw new HresException('Could not reach the HRES API: ' . $problem, 'connection_error');
            }
            if (($status === 429 || $status === 503) && $attempt < $this->maxRetries) {
                $wait = (int) ($received['retry-after'] ?? 5);
                if ($wait <= 60) {
                    sleep(max(1, $wait));
                    continue;
                }
            }
            if ($status >= 400) {
                throw HresException::fromResponse($status, (string) $response);
            }

            return [$received, (string) $response];
        }
    }
}
