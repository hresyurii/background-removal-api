'use strict';
// Offline tests of the MCP server over stdio with a fake HRES API.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const posted = [];
const job = (status) => ({id: 'job_1', status, credits: {charged: 8, free: false},
  results: status === 'succeeded' ? [{content_type: 'image/png', width: 1024, height: 1024, url: 'https://api.hresyurii.com/v2/files/x'}] : []});

let api;
let base;
let dir;
test.before(async () => {
  api = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('latin1');
      posted.push({url: req.url, body, key: req.headers['x-api-key']});
      const send = (status, data, type = 'application/json', headers = {}) => {
        res.writeHead(status, {'Content-Type': type, ...headers});
        res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data));
      };
      if (req.url === '/v2/scenes') return send(200, {data: [{id: 'drinks--a', family: 'drinks'}, {id: 'neon--b', family: 'neon'}], apparel: [{id: 'apparel--c'}]});
      if (req.headers['x-api-key'] !== 'hres_test') return send(403, {errors: [{code: 'invalid_api_key', title: 'Invalid API Key'}]});
      if (req.url === '/v1.0/removebg') return send(200, PNG, 'image/png', {'X-Width': '1', 'X-Height': '1', 'X-Credits-Charged': '1'});
      if (req.url.startsWith('/v2/jobs/job_1/results/0')) return send(200, PNG, 'image/png');
      if (req.url.startsWith('/v2/jobs')) return send(200, job('succeeded'));
      if (req.url === '/v2/account') return send(200, {credits: {balance: 12, free_photos: 3}});
      return send(404, {errors: [{code: 'not_found', title: 'Not found'}]});
    });
  });
  await new Promise((r) => api.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${api.address().port}`;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hres-mcp-'));
  fs.writeFileSync(path.join(dir, 'mug.png'), PNG);
  fs.writeFileSync(path.join(dir, 'secret.txt'), 'not an image');
});
test.after(() => {
  api.close();
  fs.rmSync(dir, {recursive: true, force: true});
});

function start(env) {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server.cjs')],
    {env: {...process.env, HRES_API_URL: base, ...env}, stdio: ['pipe', 'pipe', 'inherit']});
  const waiting = new Map();
  let buffer = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      waiting.get(message.id)?.(message);
    }
  });
  let id = 0;
  const request = (method, params) => new Promise((resolve) => {
    id += 1;
    waiting.set(id, resolve);
    child.stdin.write(`${JSON.stringify({jsonrpc: '2.0', id, method, params})}\n`);
  });
  const call = async (name, args) => (await request('tools/call', {name, arguments: args})).result;
  return {child, request, call};
}

test('handshake, tool list, tools', async () => {
  const s = start({HRES_API_KEY: 'hres_test'});
  const init = await s.request('initialize', {protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 't', version: '1'}});
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.name, 'hres');
  s.child.stdin.write(`${JSON.stringify({jsonrpc: '2.0', method: 'notifications/initialized'})}\n`);
  const {result: {tools}} = await s.request('tools/list', {});
  assert.deepEqual(tools.map((t) => t.name), ['remove_background', 'white_background', 'scene', 'list_scenes', 'account']);
  assert.equal((await s.request('resources/list', {})).error.code, -32601);

  const removed = await s.call('remove_background', {image_path: path.join(dir, 'mug.png')});
  assert.equal(removed.isError, undefined, removed.content[0].text);
  assert.equal(removed.structuredContent.path, path.join(dir, 'mug-no-bg.png'));
  assert.ok(fs.existsSync(removed.structuredContent.path));
  const again = await s.call('remove_background', {image_path: path.join(dir, 'mug.png')});
  assert.equal(again.structuredContent.path, path.join(dir, 'mug-no-bg-2.png'));

  const scene = await s.call('scene', {image_path: path.join(dir, 'mug.png'), prompt: 'on a table', output_path: path.join(dir, 's.png')});
  assert.match(scene.content[0].text, /8 credit/);
  assert.match(posted.map((p) => p.body).join(), /"prompt":"on a table"/);
  const taken = await s.call('scene', {image_path: path.join(dir, 'mug.png'), output_path: path.join(dir, 's.png')});
  assert.match(taken.content[0].text, /already exists/);
  assert.equal(taken.isError, true);

  const secret = await s.call('white_background', {image_path: path.join(dir, 'secret.txt')});
  assert.equal(secret.isError, true);
  assert.match(secret.content[0].text, /Not a JPEG/);
  assert.ok(!posted.some((p) => p.body.includes('not an image')));

  assert.match((await s.call('list_scenes', {filter: 'drink'})).content[0].text, /^drinks: drinks--a$/);
  assert.match((await s.call('account', {})).content[0].text, /Credits: 12/);
  s.child.stdin.end();
});

test('without a key the tools explain how to get one', async () => {
  const s = start({HRES_API_KEY: ''});
  await s.request('initialize', {protocolVersion: '2099-01-01', capabilities: {}, clientInfo: {name: 't', version: '1'}});
  const result = await s.call('account', {});
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /api\.hresyurii\.com\/keys\?src=dev-mcp/);
  assert.match((await s.call('list_scenes', {})).content[0].text, /neon: neon--b/);
  s.child.stdin.end();
});

test('the vendored client is the library client', () => {
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'src', 'client.cjs'), 'utf8'),
    fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'src', 'client.cjs'), 'utf8'));
});
