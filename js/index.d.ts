export declare const API_URL: string;

export interface ClientOptions {
  /** Default: process.env.HRES_API_KEY. Keys: https://api.hresyurii.com/keys */
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
}

export type ImageInput = string | URL | Buffer | Uint8Array | ArrayBuffer | Blob | {path: string} | {url: string} | {base64: string};

export interface RemoveParams {
  size?: 'auto' | 'preview' | 'small' | 'regular' | 'medium' | 'hd' | 'full' | '4k' | '50MP' | string;
  format?: 'auto' | 'png' | 'jpg' | 'webp' | 'zip';
  type?: string;
  bgColor?: string;
  bg_color?: string;
  bgImageUrl?: string;
  bg_image_url?: string;
  bgImageFile?: ImageInput;
  crop?: boolean;
  cropMargin?: string;
  crop_margin?: string;
  scale?: string;
  position?: string;
  roi?: string;
  channels?: 'rgba' | 'alpha';
  semitransparency?: boolean;
  [key: string]: unknown;
}

export interface JobOptions {
  params?: Record<string, unknown>;
  jobId?: string;
  uploadId?: string;
  webhookUrl?: string;
  metadata?: Record<string, unknown>;
  idempotencyKey?: string;
  wait?: number;
  waitTimeoutMs?: number;
}

export declare class Result {
  content: Buffer;
  contentType: string;
  width?: number;
  height?: number;
  creditsCharged: number;
  free: boolean;
  url?: string;
  job?: Record<string, any>;
  readonly extension: string;
  save(file: string): Promise<string>;
}

export declare class HresError extends Error {
  status: number | null;
  code: string;
  title: string;
  detail: string;
  job?: Record<string, any>;
  errors?: Array<{code?: string; title: string; detail?: string}>;
  retryAfter?: string;
}

export declare class Client {
  constructor(options?: ClientOptions);
  removeBackground(image: ImageInput, params?: RemoveParams): Promise<Result>;
  whiteBackground(image: ImageInput, options?: JobOptions): Promise<Result>;
  amazonMainImage(image: ImageInput, options?: JobOptions & {shadow?: boolean}): Promise<Result>;
  scene(image: ImageInput, options?: JobOptions & {sceneId?: string}): Promise<Result>;
  sceneText(image: ImageInput, options: JobOptions & {prompt: string}): Promise<Result>;
  createJob(op: string, image?: ImageInput, options?: JobOptions): Promise<Record<string, any>>;
  getJob(id: string, options?: {wait?: number}): Promise<Record<string, any>>;
  run(op: string, image?: ImageInput, options?: JobOptions): Promise<Result>;
  account(): Promise<{credits: {balance: number; reserved: number; free_photos: number; free_photos_reserved: number}}>;
  operations(): Promise<Record<string, any>>;
  scenes(): Promise<{data: Array<{id: string}>; apparel: Array<{id: string}>}>;
}

// ---- compatible with the `remove.bg` npm package ----

export interface RemoveBgOptions extends RemoveParams {
  apiKey: string;
  outputFile?: string;
  add_shadow?: boolean;
  baseUrl?: string;
}

export interface RemoveBgResult {
  base64img: string;
  creditsCharged: number;
  detectedType?: string;
  resultWidth?: number;
  resultHeight?: number;
}

export interface RemoveBgError {
  code?: string;
  title: string;
  detail?: string;
}

export declare function removeBackgroundFromImageFile(options: RemoveBgOptions & {path: string}): Promise<RemoveBgResult>;
export declare function removeBackgroundFromImageUrl(options: RemoveBgOptions & {url: string}): Promise<RemoveBgResult>;
export declare function removeBackgroundFromImageBase64(options: RemoveBgOptions & {base64img: string}): Promise<RemoveBgResult>;
