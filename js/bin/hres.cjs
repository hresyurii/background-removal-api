#!/usr/bin/env node
'use strict';
// `hres` command line: remove backgrounds, make white-background photos and scenes.

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const {parseArgs} = require('node:util');
const {Client, VERSION} = require('../src/client.cjs');

const COMMANDS = ['remove', 'white', 'scene', 'account', 'scenes'];
const SUFFIX = {remove: '-no-bg', white: '-white', scene: '-scene'};
const OUTPUT_EXT = {white: '.jpg', scene: '.png'};

const HELP = `hres ${VERSION} — HRES API command line (compatible with the remove.bg API)

usage: hres [remove|white|scene] <file or URL>... [options]
       hres account | scenes

examples:
  hres photo.jpg                          remove the background -> photo-no-bg.png
  hres white *.jpg --output-directory out white background for a folder of photos
  hres scene mug.jpg --scene auto         the product in a ready-made scene (8 credits)
  hres scene mug.jpg --prompt "on a wooden table by a window"
  hres account                            balance and free photos

options:
  --api-key KEY            default: HRES_API_KEY (get one at https://api.hresyurii.com/keys)
  -o, --output FILE        output file (one input only)
  --output-directory DIR   directory for the results
  --reprocess-existing     make results again even if they exist (skipped by default); alias --overwrite
  --confirm-batch-over N   ask before a batch larger than N (default 50; -1: never ask)

background removal (remove.bg parameters):
  --size auto  --format png|jpg|webp|zip  --type  --channels  --bg-color  --crop  --crop-margin 5%
  --extra-api-options 'scale=80%&position=center'

scene:
  --scene ID (default auto, list: hres scenes)  --prompt "your own scene"`;

const isUrl = (v) => /^https?:\/\//i.test(v);

function stem(source) {
  let name = source;
  if (isUrl(source)) name = new URL(source).pathname.replace(/\/+$/, '').split('/').pop() || 'image';
  return path.parse(path.basename(name)).name || 'image';
}

function outputPath(o, command, source) {
  if (o.output) return o.output;
  let ext = OUTPUT_EXT[command];
  if (!ext) {
    const fmt = (o.format || '').toLowerCase();
    ext = {jpg: '.jpg', jpeg: '.jpg', webp: '.webp', zip: '.zip'}[fmt] || '.png';
    if (!fmt && o['bg-color'] && !o.channels) ext = '.jpg';
  }
  if (o['output-directory']) return path.join(o['output-directory'], stem(source) + ext);
  const dir = isUrl(source) ? '' : path.dirname(source);
  return path.join(dir, stem(source) + SUFFIX[command] + ext);
}

function removeParams(o) {
  const params = {size: o.size || 'auto', format: o.format, type: o.type, channels: o.channels,
    bg_color: o['bg-color'], crop_margin: o['crop-margin']};
  if (o.crop || o['crop-margin']) params.crop = true;
  if (o['extra-api-options']) Object.assign(params, Object.fromEntries(new URLSearchParams(o['extra-api-options'])));
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
}

async function main(argv) {
  const args = [...argv];
  if (args.length && !COMMANDS.includes(args[0]) && !['-h', '--help', '--version'].includes(args[0])) args.unshift('remove');
  let parsed;
  try {
    parsed = parseArgs({args, allowPositionals: true, options: {
      help: {type: 'boolean', short: 'h'}, version: {type: 'boolean'}, 'api-key': {type: 'string'},
      output: {type: 'string', short: 'o'}, 'output-directory': {type: 'string'},
      'reprocess-existing': {type: 'boolean'}, overwrite: {type: 'boolean'},
      'confirm-batch-over': {type: 'string'}, size: {type: 'string'}, format: {type: 'string'}, type: {type: 'string'},
      channels: {type: 'string'}, 'bg-color': {type: 'string'}, crop: {type: 'boolean'},
      'crop-margin': {type: 'string'}, 'extra-api-options': {type: 'string'}, scene: {type: 'string'},
      prompt: {type: 'string'},
    }});
  } catch (error) {
    console.error(`hres: ${error.message}`);
    return 2;
  }
  const o = parsed.values;
  const [command, ...inputs] = parsed.positionals;
  if (o.version) {
    console.log(`hres ${VERSION}`);
    return 0;
  }
  if (o.help || !command) {
    console.log(HELP);
    return o.help ? 0 : 2;
  }
  let client;
  try {
    client = new Client({apiKey: o['api-key'] || process.env.HRES_API_KEY});
  } catch (error) {
    console.error(`hres: ${error.message}`);
    return 2;
  }

  try {
    if (command === 'account') {
      const {credits} = await client.account();
      console.log(`credits: ${credits.balance} (1 credit = $0.01)\nfree photos: ${credits.free_photos}`);
      return 0;
    }
    if (command === 'scenes') {
      const catalog = await client.scenes();
      for (const item of [...(catalog.data || []), ...(catalog.apparel || [])]) console.log(item.id);
      return 0;
    }
  } catch (error) {
    console.error(`hres: ${error.message}`);
    return 1;
  }

  if (!inputs.length) {
    console.error('hres: give at least one image file or URL');
    return 2;
  }
  if (o.output && inputs.length > 1) {
    console.error('hres: --output takes one input; use --output-directory for several');
    return 2;
  }
  if (o['output-directory']) fs.mkdirSync(o['output-directory'], {recursive: true});

  const todo = [];
  const planned = new Set();
  for (const source of inputs) {
    let out = outputPath(o, command, source);
    if (path.resolve(out) === path.resolve(source)) {
      console.error(`skipped ${source}: the output would overwrite the input`);
      continue;
    }
    const {dir, name, ext} = path.parse(out);
    for (let n = 2; planned.has(out); n++) out = path.join(dir, `${name}-${n}${ext}`); // two inputs with one name
    planned.add(out);
    if (fs.existsSync(out) && !(o['reprocess-existing'] || o.overwrite)) {
      console.log(`skipped ${source}: ${out} exists (--reprocess-existing to make it again)`);
      continue;
    }
    todo.push([source, out]);
  }

  const limit = o['confirm-batch-over'] === undefined ? 50 : Number(o['confirm-batch-over']);
  if (limit >= 0 && todo.length > limit) {
    if (!process.stdin.isTTY) {
      console.error(`hres: ${todo.length} images is more than --confirm-batch-over ${limit}; pass --confirm-batch-over -1`);
      return 2;
    }
    const rl = readline.createInterface({input: process.stdin, output: process.stdout});
    const answer = await rl.question(`Process ${todo.length} images? [y/N] `);
    rl.close();
    if (answer.trim().toLowerCase() !== 'y') return 1;
  }

  let failed = 0;
  for (const [source, out] of todo) {
    try {
      let result;
      if (command === 'remove') result = await client.removeBackground(source, removeParams(o));
      else if (command === 'white') result = await client.whiteBackground(source);
      else if (o.prompt) result = await client.sceneText(source, {prompt: o.prompt});
      else result = await client.scene(source, {sceneId: o.scene || 'auto'});
      await result.save(out);
      console.log(`${source} -> ${out} (${result.free ? 'free photo' : `${result.creditsCharged} credit(s)`})`);
    } catch (error) {
      failed++;
      console.error(`failed ${source}: ${error.message}`);
      if ([401, 402, 403].includes(error.status)) break;
    }
  }
  return failed ? 1 : 0;
}

main(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
});
