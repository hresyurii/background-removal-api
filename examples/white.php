<?php
// Usage: HRES_API_KEY=... php white.php photo.jpg
require __DIR__ . '/../vendor/autoload.php'; // composer require hres/background-removal

$client = new Hres\Client(getenv('HRES_API_KEY'));
try {
    $client->whiteBackground($argv[1])->save(pathinfo($argv[1], PATHINFO_FILENAME) . '-white.jpg');
} catch (Hres\HresException $error) {
    fwrite(STDERR, $error->getMessage() . PHP_EOL);
    exit(1);
}
