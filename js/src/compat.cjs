'use strict';
// Drop-in replacement for the `remove.bg` npm package, pointed at the HRES API. Change one line and your key:
//   import { removeBackgroundFromImageFile } from 'remove.bg'  ->  from 'hres-background-removal'
// Same function names, options, result fields and rejection (an array of {title, detail}).

const fsp = require('node:fs/promises');
const {Client} = require('./client.cjs');

const OPTION_NAMES = ['type', 'format', 'scale', 'position', 'roi', 'crop_margin', 'bg_color', 'bg_image_url',
  'channels', 'add_shadow'];

async function send(options, image) {
  try {
    const params = {size: options.size || 'preview'};
    for (const name of OPTION_NAMES) {
      if (options[name] !== undefined && options[name] !== null) params[name] = options[name];
    }
    if (options.crop === true) params.crop = true;
    const client = new Client({apiKey: options.apiKey, baseUrl: options.baseUrl, maxRetries: 0});
    const result = await client.removeBackground(image, params);
    if (options.outputFile) await fsp.writeFile(options.outputFile, result.content);
    return {
      base64img: result.content.toString('base64'),
      creditsCharged: result.creditsCharged,
      detectedType: result.type,
      resultWidth: result.width,
      resultHeight: result.height,
    };
  } catch (error) {
    throw error.errors || [{title: error.title || error.message, detail: error.detail || error.message}];
  }
}

const removeBackgroundFromImageFile = (options) => send(options, {path: options.path});
const removeBackgroundFromImageUrl = (options) => send(options, {url: options.url});
const removeBackgroundFromImageBase64 = (options) => send(options, {base64: options.base64img});

module.exports = {removeBackgroundFromImageFile, removeBackgroundFromImageUrl, removeBackgroundFromImageBase64};
