---
name: product-photos
description: Edit e-commerce product photos with the HRES tools - remove a background, put a product on pure white for Amazon, eBay, Etsy or Shopify listings, or place it in a ready-made scene. Use when the user asks to remove or replace a photo background, prepare marketplace main images, or process a folder of product photos.
---

# Product photos with HRES

The HRES MCP server in this plugin gives you five tools:

| Tool | Use it for | Cost |
|---|---|---|
| `white_background` | Marketplace main images: the product on pure white at the photo's full size (up to 10 MP), saved as JPEG | 1 credit |
| `remove_background` | A transparent PNG cut-out, or the subject on a flat colour (`bg_color`, for example `white` or `81d4fa`); `crop: true` crops to the subject | 1 credit |
| `scene` | The product in a ready-made scene (`scene_id` from `list_scenes`, or `auto`) or in a scene described in a short `prompt`; 1024×1024 PNG | 8 credits |
| `list_scenes` | Ready-made scene ids, optionally filtered, for example `studio` | free |
| `account` | Credits and free test photos left on the API key | free |

1 credit = $0.01. The first API key includes 50 free test photos for background removal and white background; results made with them carry a small hresyurii.com mark.

## How to work

1. Pick the tool from the user's goal: a marketplace main image → `white_background`; a cut-out for design work → `remove_background`; a lifestyle or ad image → `scene`.
2. Before a batch, call `account` and tell the user how many credits the batch will use (number of photos × cost per photo). Ask before spending more than the user expects.
3. Pass each photo as `image_path` (a local JPEG, PNG or WebP) or `image_url` (a public http or https URL). Work through a folder one file at a time, then report which files succeeded and which failed.
4. Results are written as new files next to the input file, or in the configured folder for image URLs. Existing files are kept: pass `overwrite: true` only when the user asks to replace them.
5. If a tool reports a missing or invalid API key, tell the user to set the key in the plugin's settings. Keys are issued at https://api.hresyurii.com/keys.

## Marketplace notes

- Amazon asks for main images on a pure white background (RGB 255, 255, 255). `white_background` produces that.
- For 10,000 photos and more, the price is negotiable: the user can write to support@hresyurii.com.

## Privacy

Only the photo you name is sent, to api.hresyurii.com. HRES processes it itself, with no third-party AI service; inputs are deleted when the job ends and results are kept for 24 hours.
