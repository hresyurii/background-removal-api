---
name: product-photos
description: Edit e-commerce product photos with the HRES API - remove a background, put a product on pure white, make an Amazon main image, or place it in a scene. Use when the user asks to remove or replace a photo background, prepare marketplace main images (Amazon, eBay, Etsy, Shopify), or process a folder of product photos.
---

# Product photos with the HRES API

You call the HRES API with `curl`. The API key is in the `HRES_API_KEY` environment variable.

## Paid processing needs the user's yes

Processing a photo spends credits. A request to look at, check or review a photo is not consent to paid processing. Before any call that creates a job, tell the user which operation you will run, on how many photos, and how many credits that costs (photos × credits per photo), and wait for a clear yes. Checking the balance, listing scenes and reading prices cost nothing and need no yes.

## The key

- Check it with `[ -n "$HRES_API_KEY" ] && echo set || echo missing`. Never print the key, write it to a file or log, or put it in a command other than as `"$HRES_API_KEY"`.
- If it is missing, tell the user to create a key at https://api.hresyurii.com/keys and add it to the `env` block of `~/.claude/settings.json` (`"HRES_API_KEY": "<key>"`) or export it in their shell, then restart Claude Code. Do not ask the user to paste the key into the chat.

## Operations and prices

| Goal | Operation | Credits | Result |
|---|---|---|---|
| Marketplace image on pure white | `white_background` | 1 | JPEG at the photo's full size, up to 10 MP |
| Amazon main image | `amazon_main_image` | 2 | square JPEG, at least 1600 px, the product about 85 % of the frame on pure #FFFFFF |
| Cut-out | `remove_background` | 1 | transparent PNG, or a flat colour with `bg_color` |
| Product in a ready-made scene | `scene` with `scene_id` (or `auto`) | 8 | 1024 px PNG |
| Product in a scene you describe | `scene_text` with a `prompt` (3–240 characters) | 8 | 1024 px PNG |

1 credit = $0.01. Only finished photos are charged; errors and failed jobs cost nothing. The first key includes 50 free test photos for background removal and white background; results made with them carry a small hresyurii.com mark. Live prices: `curl -s https://api.hresyurii.com/v2/operations`. For 10,000 photos and more the price is negotiable: support@hresyurii.com.

## Balance

```bash
curl -s -H "X-Api-Key: $HRES_API_KEY" https://api.hresyurii.com/v2/account
```

## One photo

Create the job. `?wait=50` keeps the request open until the job ends, up to 60 seconds:

```bash
job=$(curl -s -X POST "https://api.hresyurii.com/v2/jobs?wait=50" \
  -H "X-Api-Key: $HRES_API_KEY" -H "Idempotency-Key: $(uuidgen)" \
  -F op=white_background -F "image_file=@photo.jpg")
```

- For a public image URL, send `-F "image_url=https://..."` instead of the file.
- Parameters go in `params` as JSON, for example `-F 'params={"scene_id":"auto"}'`, `-F 'params={"prompt":"on a marble table, soft daylight"}'` or `-F 'params={"format":"png","crop":true}'`.
- The Idempotency-Key makes a repeated request return the same job instead of a second one. Without `uuidgen`, use `python3 -c 'import uuid; print(uuid.uuid4())'`.
- Read `id` and `status` from the JSON with `jq`, or with `python3 -c 'import json,sys; j=json.load(sys.stdin); print(j["id"], j["status"])'`.
- While `status` is `queued` or `running`, ask again with `curl -s -H "X-Api-Key: $HRES_API_KEY" "https://api.hresyurii.com/v2/jobs/$id?wait=30"` until it is `succeeded`, `failed`, `canceled` or `expired`.
- On `succeeded`, download the result:

```bash
curl -s -f -H "X-Api-Key: $HRES_API_KEY" -o photo-white.jpg "https://api.hresyurii.com/v2/jobs/$id/results/0"
```

- On `failed`, show the user `error.title` and `error.detail`. Nothing was charged.

Ready-made scene ids: `curl -s https://api.hresyurii.com/v2/scenes`.

## A folder

Agree the total number of credits with the user first. Then work through the files one at a time (JPEG, PNG or WebP, up to 22 MB). Save each result next to its input with a suffix (`-white.jpg`, `-amazon.jpg`, `-cutout.png`, `-scene.png`). Never overwrite an existing file unless the user asks. At the end, report which files succeeded and which failed.

## Errors

- 402: not enough credits. The user can buy credits at https://api.hresyurii.com/keys.
- 403: the key is missing or invalid.
- 429: the key's queue is full. Wait the number of seconds in `Retry-After`, then retry.

## Code written for the remove.bg API

The HRES API accepts the same request as the remove.bg API. Change `https://api.remove.bg/v1.0/` to `https://api.hresyurii.com/v1.0/` and put the HRES key in the same `X-Api-Key` header. Details: https://api.hresyurii.com/docs

## Marketplace notes

Amazon asks for main images on a pure white background (RGB 255, 255, 255). Use `amazon_main_image` for a square image ready for the listing, or `white_background` to keep the photo's own size.

## Privacy

Only the photo the user names is sent, over HTTPS, to api.hresyurii.com. HRES processes it itself, with no third-party AI service. Inputs are deleted when the job ends, and results are kept for 24 hours.
