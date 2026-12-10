<?php
// A fake HRES API for the offline tests (php -S).
$png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$json = function ($status, $data) {
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode($data);
};
$job = function ($status) {
    return ['id' => 'job_1', 'status' => $status, 'credits' => ['charged' => 1, 'free' => false],
        'results' => $status === 'succeeded' ? [['content_type' => 'image/png', 'width' => 1, 'height' => 1]] : []];
};
if (($_SERVER['HTTP_X_API_KEY'] ?? '') !== 'hres_test') {
    return $json(403, ['errors' => [['code' => 'invalid_api_key', 'title' => 'Invalid API key']]]);
}
if ($path === '/v1.0/removebg') {
    if (empty($_FILES['image_file']) && empty($_POST['image_url']) && empty($_POST['image_file_b64'])) {
        return $json(400, ['errors' => [['code' => 'missing_source', 'title' => 'No source']]]);
    }
    header('Content-Type: image/png');
    header('X-Width: 1');
    header('X-Height: 1');
    header('X-Credits-Charged: 1');
    header('X-Size-Sent: ' . ($_POST['size'] ?? ''));
    echo $png;
    return true;
}
if ($path === '/v1.0/account') {
    return $json(200, ['data' => ['attributes' => ['credits' => ['total' => 5]]]]);
}
if (strpos($path, '/v2/jobs/job_1/results/0') === 0) {
    header('Content-Type: image/png');
    echo $png;
    return true;
}
if (strpos($path, '/v2/jobs/job_1') === 0) {
    return $json(200, $job('succeeded'));
}
if (strpos($path, '/v2/jobs') === 0) {
    $body = json_decode(file_get_contents('php://input'), true);
    return $json(202, $job(($body['op'] ?? '') === 'scene_text' ? 'failed' : 'queued'));
}
if ($path === '/v2/account') {
    return $json(200, ['credits' => ['balance' => 5, 'free_photos' => 2]]);
}
return $json(404, ['errors' => [['code' => 'not_found', 'title' => 'Not found']]]);
