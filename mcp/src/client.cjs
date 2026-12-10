'use strict';
// HRES API client: background removal, white backgrounds, Amazon main images and AI scenes.
// Docs: https://api.hresyurii.com  ·  API keys: https://api.hresyurii.com/keys
// No dependencies; Node 18.3+.

const fsp = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const API_URL = 'https://api.hresyurii.com';
const VERSION = '1.0.0';
const USER_AGENT = `hres-js/${VERSION} (+https://github.com/hresyurii/background-removal-api)`;
const FINAL = ['succeeded', 'failed', 'canceled', 'expired'];
const INLINE_LIMIT = 8 * 1024 * 1024; // larger files go as multipart
const SNAKE = {bgColor: 'bg_color', cropMargin: 'crop_margin', typeLevel: 'type_level', bgImageUrl: 'bg_image_url',
  addShadow: 'add_shadow', shadowType: 'shadow_type', shadowOpacity: 'shadow_opacity'};

class HresError extends Error {
  constructor(status, code, title, detail = '', job = undefined) {
    super(`${status ? `HTTP ${status} ` : ''}${code}: ${title}${detail && detail !== title ? ` (${detail})` : ''}`);
    this.name = 'HresError';
    this.status = status;
    this.code = code;
    this.title = title;
    this.detail = detail;
    this.job = job;
  }
}

class Result {
  constructor(fields) {
    Object.assign(this, fields);
  }

  /** Write the image to a file and return the path. */
  async save(file) {
    await fsp.writeFile(file, this.content);
    return file;
  }

  get extension() {
    return {'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'application/zip': '.zip'}[
      String(this.contentType).split(';')[0].trim()] || '.bin';
  }
}

const isUrl = (v) => typeof v === 'string' && /^https?:\/\//i.test(v);

/** image: a file path, an http(s) URL, a Buffer / Uint8Array / ArrayBuffer / Blob, or {path|url|base64}. */
async function readSource(image) {
  if (image === undefined || image === null || image === '') throw new TypeError('no image given');
  if (isUrl(image)) return {kind: 'url', url: image};
  if (typeof image === 'string') return {kind: 'file', name: path.basename(image), data: await fsp.readFile(image)};
  if (image instanceof URL) return {kind: 'url', url: image.href};
  if (typeof Blob !== 'undefined' && image instanceof Blob) {
    return {kind: 'file', name: image.name || 'image', data: Buffer.from(await image.arrayBuffer())};
  }
  if (image instanceof ArrayBuffer) return {kind: 'file', name: 'image', data: Buffer.from(image)};
  if (ArrayBuffer.isView(image)) {
    return {kind: 'file', name: 'image', data: Buffer.from(image.buffer, image.byteOffset, image.byteLength)};
  }
  if (image.url) return {kind: 'url', url: image.url};
  if (image.base64) return {kind: 'b64', base64: image.base64};
  if (image.path) return readSource(image.path);
  throw new TypeError('image must be a path, a URL, a Buffer, a Blob or {url} / {base64} / {path}');
}

const toValue = (v) => (typeof v === 'boolean' ? String(v) : String(v));

function removeFields(params) {
  const out = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    out[SNAKE[k] || k] = toValue(v);
  }
  return out;
}

class Client {
  constructor({apiKey = process.env.HRES_API_KEY, baseUrl = API_URL, timeoutMs = 120000, maxRetries = 2,
    fetch: fetchImpl = globalThis.fetch} = {}) {
    if (!apiKey) throw new TypeError('no API key: pass apiKey or set HRES_API_KEY (get one at https://api.hresyurii.com/keys)');
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.maxRetries = maxRetries;
    this.fetch = fetchImpl;
  }

  async request(method, pathname, {query, headers = {}, body, json} = {}) {
    const url = new URL(this.baseUrl + pathname);
    for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, String(v));
    const h = {'X-Api-Key': this.apiKey, 'User-Agent': USER_AGENT, ...headers};
    if (json !== undefined) h['Content-Type'] = 'application/json';
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await this.fetch(url, {method, headers: h, body: json !== undefined ? JSON.stringify(json) : body,
          signal: AbortSignal.timeout(this.timeoutMs), redirect: 'error'});
      } catch (error) {
        throw new HresError(null, 'connection_error', 'Could not reach the HRES API', String(error.cause?.message || error.message));
      }
      if ((response.status === 429 || response.status === 503) && attempt < this.maxRetries) {
        const wait = Number(response.headers.get('Retry-After') || 5);
        if (wait <= 60) {
          await response.arrayBuffer();
          await new Promise((r) => setTimeout(r, Math.max(wait, 1) * 1000));
          continue;
        }
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const error = (data.errors && data.errors[0]) || {};
        const out = new HresError(response.status, error.code || `http_${response.status}`,
          error.title || response.statusText || 'Request failed', error.detail || '');
        out.errors = data.errors || [{title: out.title, detail: out.detail}];
        out.retryAfter = response.headers.get('Retry-After') || undefined;
        throw out;
      }
      return response;
    }
  }

  /** Remove the background (remove.bg-compatible v1). 1 credit. params: size, format, bgColor, crop, … */
  async removeBackground(image, params = {}) {
    const source = await readSource(image);
    const {bgImageFile, ...rest} = params;
    const fields = removeFields({size: 'auto', ...rest});
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    if (source.kind === 'file') form.append('image_file', new Blob([source.data]), source.name);
    else if (source.kind === 'url') form.append('image_url', source.url);
    else form.append('image_file_b64', source.base64);
    if (bgImageFile) {
      const bg = await readSource(bgImageFile);
      form.append('bg_image_file', new Blob([bg.data]), bg.name);
    }
    const response = await this.request('POST', '/v1.0/removebg', {body: form});
    const head = (name) => response.headers.get(name);
    const charged = Number(head('X-Credits-Charged') || 0);
    return new Result({
      content: Buffer.from(await response.arrayBuffer()),
      contentType: head('Content-Type') || 'image/png',
      width: Number(head('X-Width')) || undefined,
      height: Number(head('X-Height')) || undefined,
      creditsCharged: charged,
      free: charged === 0,
      type: head('X-Type') || undefined,
      foreground: head('X-Foreground-Width') ? Object.fromEntries(['top', 'left', 'width', 'height'].map(
        (k) => [k, Number(head(`X-Foreground-${k[0].toUpperCase()}${k.slice(1)}`))])) : undefined,
    });
  }

  /** Create a v2 job and return it. image may be omitted when jobId or uploadId is given. */
  async createJob(op, image, {params, jobId, uploadId, webhookUrl, metadata, idempotencyKey, wait = 0} = {}) {
    const headers = {'Idempotency-Key': idempotencyKey || randomUUID()};
    const extra = {};
    if (params) extra.params = params;
    if (webhookUrl) extra.webhook_url = webhookUrl;
    if (metadata) extra.metadata = metadata;
    const query = wait ? {wait} : undefined;
    let input;
    if (jobId) input = {job_id: jobId};
    else if (uploadId) input = {upload_id: uploadId};
    else {
      const source = await readSource(image);
      if (source.kind === 'url') input = {image_url: source.url};
      else if (source.kind === 'b64') input = {image_file_b64: source.base64};
      else if (source.data.length <= INLINE_LIMIT) input = {image_file_b64: source.data.toString('base64')};
      else {
        const form = new FormData();
        form.append('op', op);
        for (const [k, v] of Object.entries(extra)) form.append(k, typeof v === 'string' ? v : JSON.stringify(v));
        form.append('image_file', new Blob([source.data]), source.name);
        return (await this.request('POST', '/v2/jobs', {query, headers, body: form})).json();
      }
    }
    return (await this.request('POST', '/v2/jobs', {query, headers, json: {...extra, op, input}})).json();
  }

  async getJob(id, {wait = 0} = {}) {
    return (await this.request('GET', `/v2/jobs/${encodeURIComponent(id)}`, {query: wait ? {wait} : undefined})).json();
  }

  /** Create a job, wait until it ends and download its result. Failed jobs are not charged. */
  async run(op, image, {waitTimeoutMs = 600000, ...options} = {}) {
    const deadline = Date.now() + waitTimeoutMs;
    const wait = Math.max(1, Math.min(60, Math.floor(this.timeoutMs / 1000) - 10));
    let job = await this.createJob(op, image, {...options, wait});
    while (!FINAL.includes(job.status)) {
      if (Date.now() > deadline) {
        throw new HresError(null, 'wait_timeout', 'The job has not finished yet',
          `job ${job.id} is still ${job.status}; read it later with getJob()`, job);
      }
      job = await this.getJob(job.id, {wait: Math.min(30, wait)});
    }
    if (job.status !== 'succeeded') {
      const e = job.error || {};
      throw new HresError(null, e.code || job.status, e.title || 'The job did not succeed', e.detail || '', job);
    }
    const item = job.results[0];
    const response = await this.request('GET', `/v2/jobs/${job.id}/results/0`);
    return new Result({
      content: Buffer.from(await response.arrayBuffer()),
      contentType: item.content_type || response.headers.get('Content-Type'),
      width: item.width,
      height: item.height,
      creditsCharged: job.credits?.charged || 0,
      free: Boolean(job.credits?.free),
      url: item.url,
      job,
    });
  }

  /** The product on pure white at the photo's full size (up to 10 MP). 1 credit, JPEG. */
  whiteBackground(image, options) {
    return this.run('white_background', image, options);
  }

  /** Amazon main image: square, at least 1600 px, product about 85 % on pure white. 2 credits. */
  amazonMainImage(image, {shadow = false, ...options} = {}) {
    return this.run('amazon_main_image', image, {...options, params: shadow ? {shadow: true} : undefined});
  }

  /** The product in a catalogue scene (see scenes()) or "auto". 8 credits, 1024 px PNG. */
  scene(image, {sceneId = 'auto', ...options} = {}) {
    return this.run('scene', image, {...options, params: {scene_id: sceneId}});
  }

  /** The product in a scene you describe (3–240 characters). 8 credits, 1024 px PNG. */
  sceneText(image, {prompt, ...options} = {}) {
    return this.run('scene_text', image, {...options, params: {prompt}});
  }

  async account() {
    return (await this.request('GET', '/v2/account')).json();
  }

  async operations() {
    return (await this.request('GET', '/v2/operations')).json();
  }

  async scenes() {
    return (await this.request('GET', '/v2/scenes')).json();
  }
}

module.exports = {API_URL, VERSION, Client, HresError, Result, readSource};
