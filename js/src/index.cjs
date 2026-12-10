'use strict';
const client = require('./client.cjs');
const compat = require('./compat.cjs');

module.exports = {
  API_URL: client.API_URL,
  Client: client.Client,
  HresError: client.HresError,
  Result: client.Result,
  removeBackgroundFromImageFile: compat.removeBackgroundFromImageFile,
  removeBackgroundFromImageUrl: compat.removeBackgroundFromImageUrl,
  removeBackgroundFromImageBase64: compat.removeBackgroundFromImageBase64,
};
