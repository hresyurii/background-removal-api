'use strict';
// Offline tests: a small fake HRES API on localhost, no key and no network needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFile} = require('node:child_process');
const {Client, HresError, removeBackgroundFromImageFile} = require('../src/index.cjs');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const seen = [];
const job = (status) => ({id: 'job_1', status, credits: {charged: 1, free: false},
  results: status === 'succeeded' ? [{content_type: 'image/png', width: 1, height: 1, url: 'https://x/f'}] : []});

function handle(req, res, body) {
  const send = (status, data, type = 'application/json', headers = {}) => {
    res.writeHead(status, {'Content-Type': type, ...headers});
    res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data));
  };
  seen.push({method: req.method, url: req.url, headers: req.headers, body: body.toString('latin1')});
  if (req.headers['x-api-key'] !== 'hres_test') return send(403, {errors: [{code: 'invalid_api_key', title: 'Invalid API key'}]});
  if (req.url === '/v1.0/removebg') {
    if (body.includes('nothing')) return send(400, {errors: [{code: 'unknown_foreground', title: 'No foreground'}]});
    return send(200, PNG, 'image/png', {'X-Width': '1', 'X-Height': '1', 'X-Credits-Charged': '1', 'X-Type': 'product'});
  }
  if (req.url.startsWith('/v2/jobs/job_1/results/0')) return send(200, PNG, 'image/png');
  if (req.url.startsWith('/v2/jobs/job_1')) return send(200, job('succeeded'));
  if (req.url.startsWith('/v2/jobs')) return send(202, job('queued'));
  if (req.url === '/v2/account') return send(200, {credits: {balance: 5, free_photos: 2}});
  if (req.url === '/v2/scenes') return send(200, {data: [{id: 'studio--a'}], apparel: []});
  return send(404, {errors: [{code: 'not_found', title: 'Not found'}]});
}

let server;
let base;
let dir;
test.before(async () => {
  server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => handle(req, res, Buffer.concat(chunks)));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hres-test-'));
  fs.writeFileSync(path.join(dir, 'mug.jpg'), Buffer.from('\xff\xd8\xff fake', 'latin1'));
});
test.after(() => {
  server.close();
  fs.rmSync(dir, {recursive: true, force: true});
});

const client = () => new Client({apiKey: 'hres_test', baseUrl: base, maxRetries: 0});

test('removeBackground sends a multipart v1 request', async () => {
  const result = await client().removeBackground(path.join(dir, 'mug.jpg'), {bgColor: 'white', crop: true});
  assert.deepEqual(result.content, PNG);
  assert.equal(result.creditsCharged, 1);
  const last = seen.at(-1);
  assert.match(last.body, /name="image_file"; filename="mug.jpg"/);
  assert.match(last.body, /name="size"\r\n\r\nauto/);
  assert.match(last.body, /name="bg_color"\r\n\r\nwhite/);
});

test('errors carry the API code', async () => {
  await assert.rejects(client().removeBackground(Buffer.from('nothing')), (e) => e instanceof HresError && e.code === 'unknown_foreground' && e.status === 400);
  await assert.rejects(new Client({apiKey: 'bad', baseUrl: base}).account(), {status: 403});
});

test('whiteBackground runs a job and downloads the result', async () => {
  seen.length = 0;
  const result = await client().whiteBackground('https://example.com/a.jpg');
  assert.deepEqual(result.content, PNG);
  assert.deepEqual(JSON.parse(seen[0].body), {op: 'white_background', input: {image_url: 'https://example.com/a.jpg'}});
  assert.ok(seen[0].headers['idempotency-key']);
});

test('remove.bg compatible function', async () => {
  const out = path.join(dir, 'compat.png');
  const result = await removeBackgroundFromImageFile({path: path.join(dir, 'mug.jpg'), apiKey: 'hres_test', baseUrl: base, outputFile: out});
  assert.equal(result.base64img, PNG.toString('base64'));
  assert.equal(result.resultWidth, 1);
  assert.deepEqual(fs.readFileSync(out), PNG);
  assert.match(seen.at(-1).body, /name="size"\r\n\r\npreview/);
  await assert.rejects(removeBackgroundFromImageFile({path: path.join(dir, 'mug.jpg'), apiKey: 'bad', baseUrl: base}),
    (errors) => Array.isArray(errors) && errors[0].title === 'Invalid API key');
});

test('CLI: remove (default command), skip existing, account', async () => {
  const bin = path.join(__dirname, '..', 'bin', 'hres.cjs');
  const preload = path.join(dir, 'base.cjs');
  fs.writeFileSync(preload, `const m=require(${JSON.stringify(path.join(__dirname, '..', 'src', 'client.cjs'))});
const f=globalThis.fetch; globalThis.fetch=(u,o)=>f(String(u).replace('https://api.hresyurii.com', ${JSON.stringify(base)}),o);`);
  const run = (...args) => new Promise((resolve) => {
    execFile(process.execPath, ['-r', preload, bin, ...args], {env: {...process.env, HRES_API_KEY: 'hres_test'}, cwd: dir},
      (error, stdout, stderr) => resolve({code: error ? error.code : 0, stdout, stderr}));
  });
  const first = await run('mug.jpg');
  assert.equal(first.code, 0, first.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'mug-no-bg.png')));
  assert.match((await run('mug.jpg')).stdout, /skipped/);
  assert.match((await run('account')).stdout, /credits: 5/);
  assert.equal((await run('white', 'mug.jpg', '--output-directory', 'w')).code, 0);
  assert.ok(fs.existsSync(path.join(dir, 'w', 'mug.jpg')));
});
