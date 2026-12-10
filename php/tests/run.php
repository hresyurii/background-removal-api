<?php
// Offline tests, no dependencies: php php/tests/run.php
foreach (['HresException', 'Result', 'Client', 'RemoveBg'] as $class) {
    require __DIR__ . "/../src/$class.php";
}
$port = 18765;
$server = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", __DIR__ . '/router.php'],
    [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) {
    usleep(100000);
}
$failures = 0;
$check = function (string $name, bool $ok) use (&$failures) {
    echo ($ok ? 'ok   ' : 'FAIL ') . $name . "\n";
    $failures += $ok ? 0 : 1;
};
$dir = sys_get_temp_dir() . '/hres-php-' . bin2hex(random_bytes(4));
mkdir($dir);
file_put_contents("$dir/mug.jpg", "\xff\xd8\xff fake");
$client = new Hres\Client('hres_test', "http://127.0.0.1:$port", 30, 0);

$result = $client->removeBackground("$dir/mug.jpg", ['bg_color' => 'white', 'crop' => true]);
$check('removeBackground returns the image', substr($result->content, 1, 3) === 'PNG' && $result->width === 1);
$result->save("$dir/out.png");
$check('save writes the file', filesize("$dir/out.png") === strlen($result->content));
$white = $client->whiteBackground("$dir/mug.jpg");
$check('whiteBackground runs a job', $white->job['id'] === 'job_1' && $white->creditsCharged === 1.0);
try {
    $client->sceneText("$dir/mug.jpg", 'never');
    $check('failed job throws', false);
} catch (Hres\HresException $e) {
    $check('failed job throws', $e->getJob()['status'] === 'failed');
}
try {
    (new Hres\Client('wrong', "http://127.0.0.1:$port"))->account();
    $check('bad key throws 403', false);
} catch (Hres\HresException $e) {
    $check('bad key throws 403', $e->getStatus() === 403 && $e->getApiCode() === 'invalid_api_key');
}

$rb = new Hres\RemoveBg('hres_test');
$rb->endpoint = "http://127.0.0.1:$port/v1.0/removebg";
$rb->url('https://example.com/a.jpg')->body(['size' => 'auto'])->save("$dir/compat.png");
$check('compat url()->save()', filesize("$dir/compat.png") > 0);
$rb->file("$dir/mug.jpg");
$check('compat file()->get()', substr($rb->get(), 1, 3) === 'PNG');
$check('compat account()', $rb->account()->data->attributes->credits->total === 5);

proc_terminate($server);
array_map('unlink', glob("$dir/*"));
rmdir($dir);
echo $failures ? "$failures failed\n" : "all passed\n";
exit($failures ? 1 : 0);
