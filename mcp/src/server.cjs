#!/usr/bin/env node
'use strict';
// HRES MCP server (stdio): remove backgrounds, white-background product photos and AI scenes.
// Auth: HRES_API_KEY. Get a key: https://api.hresyurii.com/keys

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {Client, HresError} = require('./client.cjs');

const VERSION = '1.0.0';
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const KEY_URL = 'https://api.hresyurii.com/keys?src=dev-mcp&n=1';
const MAX_BYTES = 22 * 1024 * 1024;

const SOURCE = {
  image_path: {type: 'string', description: 'Path to a local JPEG, PNG or WebP photo (give this or image_url)'},
  image_url: {type: 'string', description: 'Public http(s) URL of the photo (give this or image_path)'},
  output_path: {type: 'string', description: 'Where to save the result. Default: next to the input file, or ~/hres-output for URLs'},
  overwrite: {type: 'boolean', description: 'Allow replacing an existing output_path (default false)'},
};
const WRITES = {readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true};
const READS = {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true};

const TOOLS = [
  {
    name: 'remove_background',
    title: 'Remove background',
    description: 'Remove the background of a photo (products, people, cars, animals). Saves a transparent PNG, or the subject on a flat colour with bg_color. 1 HRES credit ($0.01); the first API key comes with 50 free test photos.',
    inputSchema: {type: 'object', additionalProperties: false, properties: {...SOURCE,
      bg_color: {type: 'string', description: 'Flat background instead of transparency, e.g. "white" or "81d4fa"'},
      crop: {type: 'boolean', description: 'Crop to the subject'}}},
    annotations: {title: 'Remove background', ...WRITES},
  },
  {
    name: 'white_background',
    title: 'White background',
    description: "Put the product on pure white at the photo's full size (up to 10 MP), for marketplace listings. Saves a JPEG. 1 HRES credit ($0.01), free test photos apply.",
    inputSchema: {type: 'object', additionalProperties: false, properties: {...SOURCE}},
    annotations: {title: 'White background', ...WRITES},
  },
  {
    name: 'scene',
    title: 'Product scene',
    description: 'Place the product in a ready-made scene (scene_id from list_scenes, default "auto") or in a scene described in words (prompt). Saves a 1024x1024 PNG. 8 HRES credits ($0.08); free test photos do not apply.',
    inputSchema: {type: 'object', additionalProperties: false, properties: {...SOURCE,
      scene_id: {type: 'string', description: 'Catalogue scene id, or "auto"'},
      prompt: {type: 'string', minLength: 3, maxLength: 240, description: 'Describe your own scene instead of scene_id'}}},
    annotations: {title: 'Product scene', ...WRITES},
  },
  {
    name: 'list_scenes',
    title: 'List scenes',
    description: 'List the ready-made scene ids for the scene tool, grouped by family. Free.',
    inputSchema: {type: 'object', additionalProperties: false, properties: {
      filter: {type: 'string', description: 'Only ids or families containing this text, e.g. "studio"'}}},
    annotations: {title: 'List scenes', ...READS},
  },
  {
    name: 'account',
    title: 'HRES balance',
    description: 'Credits and free test photos left on the API key. Free.',
    inputSchema: {type: 'object', additionalProperties: false, properties: {}},
    annotations: {title: 'HRES balance', ...READS},
  },
];

class ToolError extends Error {}

const expand = (p) => path.resolve(p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

function client() {
  const apiKey = (process.env.HRES_API_KEY || '').trim();
  if (!apiKey || apiKey.startsWith('${')) {
    throw new ToolError(`No HRES API key. Set HRES_API_KEY in the MCP server settings. Get a key (50 free test photos) at ${KEY_URL}`);
  }
  return new Client({apiKey, baseUrl: process.env.HRES_API_URL || undefined});
}

/** Only real images are read from disk, so a wrong path can never send another file out. */
async function localImage(file) {
  const resolved = expand(file);
  let stat;
  try {
    stat = await fsp.stat(resolved);
  } catch {
    throw new ToolError(`File not found: ${resolved}`);
  }
  if (!stat.isFile()) throw new ToolError(`Not a file: ${resolved}`);
  if (stat.size > MAX_BYTES) throw new ToolError(`File is larger than 22 MB: ${resolved}`);
  const data = await fsp.readFile(resolved);
  const jpeg = data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const png = data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP';
  if (!jpeg && !png && !webp) throw new ToolError(`Not a JPEG, PNG or WebP image: ${resolved}`);
  return {resolved, data};
}

async function source(args) {
  const {image_path: file, image_url: url} = args;
  if (Boolean(file) === Boolean(url)) throw new ToolError('Give exactly one of image_path or image_url.');
  if (url) {
    if (!/^https?:\/\//i.test(url)) throw new ToolError('image_url must be an http(s) URL.');
    const name = path.parse(new URL(url).pathname.replace(/\/+$/, '').split('/').pop() || 'image').name || 'image';
    return {input: {url}, dir: process.env.HRES_OUTPUT_DIR && !process.env.HRES_OUTPUT_DIR.startsWith('${')
      ? expand(process.env.HRES_OUTPUT_DIR) : path.join(os.homedir(), 'hres-output'), stem: name};
  }
  const {resolved, data} = await localImage(file);
  return {input: data, dir: path.dirname(resolved), stem: path.parse(resolved).name};
}

function target(args, src, suffix, ext) {
  if (args.output_path) {
    const out = expand(args.output_path);
    const given = path.extname(out).toLowerCase().replace('.jpeg', '.jpg');
    if (given !== ext) throw new ToolError(`This result is a ${ext.slice(1).toUpperCase()} file; give an output_path ending in ${ext}.`);
    if (fs.existsSync(out) && !args.overwrite) throw new ToolError(`${out} already exists (pass overwrite: true to replace it).`);
    return out;
  }
  let out = path.join(src.dir, `${src.stem}-${suffix}${ext}`);
  for (let n = 2; fs.existsSync(out); n++) out = path.join(src.dir, `${src.stem}-${suffix}-${n}${ext}`);
  return out;
}

async function save(result, out) {
  await fsp.mkdir(path.dirname(out), {recursive: true});
  await fsp.writeFile(out, result.content);
  const info = {path: out, width: result.width, height: result.height, credits_charged: result.creditsCharged,
    free_photo: result.free, ...(result.url ? {download_url: result.url, download_url_valid: '24 hours'} : {})};
  const cost = result.free ? 'paid with a free test photo (small hresyurii.com mark)' : `${result.creditsCharged} credit(s) charged`;
  const text = [`Saved ${out}`, result.width ? `${result.width}x${result.height}, ${cost}` : cost,
    ...(result.url ? [`Download link (24 h): ${result.url}`] : [])].join('\n');
  return {content: [{type: 'text', text}], structuredContent: info};
}

const HANDLERS = {
  async remove_background(args) {
    const api = client();
    const src = await source(args);
    let ext = args.bg_color ? '.jpg' : '.png';
    if (args.output_path && /\.(png|jpe?g|webp)$/i.test(args.output_path)) {
      ext = path.extname(args.output_path).toLowerCase().replace('.jpeg', '.jpg');
    }
    const out = target(args, src, 'no-bg', ext);
    const result = await api.removeBackground(src.input, {format: ext.slice(1), bg_color: args.bg_color,
      crop: args.crop || undefined});
    return save(result, out);
  },
  async white_background(args) {
    const api = client();
    const src = await source(args);
    const out = target(args, src, 'white', '.jpg');
    return save(await api.whiteBackground(src.input), out);
  },
  async scene(args) {
    if (args.scene_id && args.prompt) throw new ToolError('Give scene_id or prompt, not both.');
    const api = client();
    const src = await source(args);
    const out = target(args, src, 'scene', '.png');
    const result = args.prompt ? await api.sceneText(src.input, {prompt: args.prompt})
      : await api.scene(src.input, {sceneId: args.scene_id || 'auto'});
    return save(result, out);
  },
  async list_scenes(args) {
    // the scene catalogue needs no key
    const api = new Client({apiKey: (process.env.HRES_API_KEY || '').trim() || 'public', baseUrl: process.env.HRES_API_URL || undefined});
    const catalog = await api.scenes();
    const wanted = String(args.filter || '').toLowerCase();
    const groups = {};
    for (const item of [...(catalog.data || []), ...(catalog.apparel || [])]) {
      const family = item.family || (item.id.startsWith('apparel--') ? 'apparel' : 'other');
      if (wanted && !`${family} ${item.id}`.toLowerCase().includes(wanted)) continue;
      (groups[family] ||= []).push(item.id);
    }
    const lines = Object.entries(groups).map(([family, ids]) => `${family}: ${ids.join(', ')}`);
    return {content: [{type: 'text', text: lines.length ? lines.join('\n') : 'No scene matches.'}]};
  },
  async account() {
    const {credits} = await client().account();
    return {content: [{type: 'text', text: `Credits: ${credits.balance} (1 credit = $0.01)\nFree test photos: ${credits.free_photos}\nTop up: ${KEY_URL}`}],
      structuredContent: {credits: credits.balance, free_photos: credits.free_photos}};
  },
};

async function callTool(name, args) {
  try {
    return await HANDLERS[name](args || {});
  } catch (error) {
    let text = error.message;
    if (error instanceof HresError && error.status === 402) text += `\nTop up at ${KEY_URL} (1,000 credits = $10).`;
    if (error instanceof HresError && error.status === 403) text += `\nCheck HRES_API_KEY: ${KEY_URL}`;
    return {content: [{type: 'text', text}], isError: true};
  }
}

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const fail = (id, code, message) => send({jsonrpc: '2.0', id, error: {code, message}});

async function handle(message) {
  if (!message || typeof message !== 'object' || typeof message.method !== 'string') return; // responses are not expected
  const {id, method, params = {}} = message;
  if (id === undefined || id === null) return; // notifications (initialized, cancelled, …)
  const reply = (result) => send({jsonrpc: '2.0', id, result});
  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0],
        capabilities: {tools: {}},
        serverInfo: {name: 'hres', title: 'HRES Product Photos', version: VERSION},
        instructions: 'Product photos with the HRES API: remove_background, white_background (1 credit each) and scene (8 credits). Results are saved as files; tell the user the path.',
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({tools: TOOLS});
    case 'tools/call':
      if (!HANDLERS[params.name]) return fail(id, -32602, `Unknown tool: ${params.name}`);
      return reply(await callTool(params.name, params.arguments));
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

function main() {
  if (process.argv.includes('--version')) {
    console.log(`hres-mcp ${VERSION}`);
    return;
  }
  if (process.argv.includes('--help')) {
    console.log(`hres-mcp ${VERSION}: MCP server for the HRES API (stdio).\nSet HRES_API_KEY (get one: ${KEY_URL}).`);
    return;
  }
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        fail(null, -32700, 'Parse error');
        continue;
      }
      for (const one of Array.isArray(message) ? message : [message]) {
        handle(one).catch((error) => {
          console.error(error);
          if (one?.id !== undefined) fail(one.id, -32603, 'Internal error');
        });
      }
    }
  });
}

if (require.main === module) main();

module.exports = {TOOLS, VERSION};
