# remove.bg-compatible background removal APIs in 2026: a comparison

*Checked 19–20 December 2026 from each provider's own documentation. Maintained by HRES, which is one of the rows. Corrections welcome as issues or pull requests.*

remove.bg's self-serve API stopped accepting requests on 1 December 2026. Several background removal APIs now say on their own pages that they accept the remove.bg request, so that existing code needs only a new address and a new key. "Compatible" means different things at different services, though: some take every remove.bg field, some quietly ignore a few, one uses a different path. This document puts the claims side by side, from each provider's own documentation, read on 19 and 20 December 2026. HRES publishes this comparison and is one of the rows; we did not send photos to the other services, so this is a comparison of what they publish, not a quality test.

**Short answer.** Seven APIs say they accept the remove.bg request: Cutmatte, removebackground.dev, Pixian, snipmat and HRES on the same `/v1.0/removebg` path; Poof on its own path with the same field names; Photoroom on its own endpoint for the basic fields. Cutmatte, removebackground.dev and HRES document the widest set of remove.bg fields and the same `X-Width`, `X-Height` and `X-Credits-Charged` headers. For large volumes Cutmatte, Poof, removebackground.dev and Pixian list lower prices than HRES ($0.01 per image); for full-size results above 10 MP, Cutmatte, removebackground.dev and Pixian allow larger outputs than HRES.

## How this was checked

- Only claims on each provider's own pages count. A service is listed only if its documentation says it accepts remove.bg requests. Slazzer, Claid and Leonardo.ai (the official successor named by Canva) use their own request formats and are not listed.
- A field is "supported" when the documentation lists it as working, "ignored" when the documentation says it is accepted but does not change the result, and "not stated" when the documentation does not mention it.
- Prices are list prices on the pricing pages, not quotes. Limits change: open the source before you migrate.
- Nothing here says which service cuts out a product better. Send the same few difficult photos (glass, hair, thin straps, white products) to every service you consider.

## Address, key and answer

| Service | Address for the remove.bg request | Key header | Answer | X-Width / X-Height / X-Credits-Charged |
|---|---|---|---|---|
| **HRES** | `https://api.hresyurii.com/v1.0/removebg` | `X-Api-Key` | image bytes; JSON with `Accept: application/json` | all three |
| Cutmatte | `https://api.cutmatte.com/v1.0/removebg` | `X-Api-Key` | image bytes; JSON with `Accept: application/json` | all three |
| removebackground.dev | `https://removebackground.dev/v1.0/removebg` | `X-Api-Key` | image bytes | all three (credits always 1) |
| Pixian | `https://api.pixian.ai/v1.0/removebg` | not stated on the migration page (Pixian's main API uses an API id and secret) | an image file in the example | all three |
| snipmat | `https://snipmat.com/api/v1.0/removebg` | `X-Api-Key` or Bearer | image bytes | not stated; `X-Credits-Balance` and rate-limit headers instead |
| Poof | `https://api.poof.bg/v1/remove` (a different path) | `x-api-key` | image bytes | not stated; `X-Image-Width` / `X-Image-Height` instead |
| Photoroom | `https://sdk.photoroom.com/v1/segment` | `x-api-key` | "the same result format" as remove.bg | not stated |

## Which remove.bg fields each one takes

| Field | HRES | Cutmatte | removebackground.dev | Pixian | snipmat | Poof | Photoroom |
|---|---|---|---|---|---|---|---|
| `image_file`, `image_url` | yes | yes | yes | yes | yes | yes | `image_file` in the example |
| `image_file_b64` | yes | yes | yes | yes (up to 1 MB) | yes | yes | not stated |
| `size` | yes | yes | yes | yes | yes | yes (full, preview, medium, hd) | yes |
| `type` | yes | yes | ignored | ignored | not stated | not stated | not stated |
| `format`: png, jpg, webp | yes | yes | yes | png, jpg | yes | yes | yes |
| `format=zip` (colour + alpha) | yes | yes | yes | yes | yes | no | not stated |
| `bg_color` | yes | yes | yes | yes | yes | yes | yes |
| `bg_image_url` | yes | yes | yes | ignored | yes | not supported (background images) | not stated |
| `crop`, `crop_margin` | yes | yes | yes | yes | `crop` yes; `crop_margin` not stated | yes | `crop` yes |
| `scale`, `position` | yes | yes | yes | ignored | yes | not stated | not stated |
| `channels` | yes | yes | yes | yes | yes | yes | not stated |
| `roi` | yes | yes | yes | ignored | not stated | not supported (region of interest) | not stated |
| `semitransparency` | accepted | ignored | ignored | ignored | not stated | not stated | not stated |

Read with the table:

- "Ignored" fields do not cause an error, so code keeps running, but the result can differ from what remove.bg returned. If your code depends on `roi`, `scale` or `position`, check that the service you pick supports them.
- HRES also accepts remove.bg's shadow fields (`add_shadow`, `shadow_type`, `shadow_opacity`) and checks them, but draws no shadow.

## Limits

| Service | Largest input | Largest result | Many photos at once |
|---|---|---|---|
| **HRES** | 22 MB, 50 MP | 10 MP (WebP up to 4 MP) | requests wait in a queue per key and are answered within 60 s; about 30 photos a minute per key; 429 only when a key's queue holds more than a minute of work |
| Cutmatte | 22 MB, 50 MP in the docs (the home page says 12 MB) | not stated in what we read | 500 megapixel-images a minute, then 429 |
| removebackground.dev | 25 MB | 25 MP (larger inputs scaled down) | 60 requests a minute per account |
| Pixian | 32 MP | 25 MP | "no hard rate limiting" |
| snipmat | 25 MB, 32 MP | not stated | 30 requests a minute (Free), 120 (Pro) |
| Poof | 20 MB | 36 MP without downscaling | 4 to 200 requests a minute, by plan |
| Photoroom | 50 MB, 6,000 px on the long side | not stated | not stated |

## Price

| Service | Free | Smallest purchase | About 1,000 images | About 10,000 images |
|---|---|---|---|---|
| **HRES** | 50 test photos with a small mark on the first key | $10 for 1,000 | $10 | $100 |
| Cutmatte | 50 full-size images once + 50 previews a month | $9 for 1,000 credits | $9 | $35 |
| removebackground.dev | the free credits work in the editor only, not the API | $1 for 50 credits | $17 (pack of 4,000) | about $33 (Pro, 15,000 for $49) |
| Pixian | test mode with a watermark | 250-credit pack; price depends on image size | see the [cost comparison](https://hresyurii.com/en/product-photo-editing-cost/?utm_source=github-analytics) | see the [cost comparison](https://hresyurii.com/en/product-photo-editing-cost/?utm_source=github-analytics) |
| snipmat | 50 credits a month | packs from $9, 4 to 9 cents an image | not published | not published |
| Poof | 100 credits a month | Pro plan $9 a month for 2,000 | $9 a month | $29 a month (Mega, 10,000) |
| Photoroom | not stated for background removal | $20 a month for 1,000 | $20 | about $200 |

Credits at Cutmatte, removebackground.dev and snipmat do not expire, according to their pages; Photoroom's unused images do not roll over; Poof sells monthly plans. HRES credits are bought as packs of $10, $50 and $200.

## What else is on the same key

Most of these services do one job: remove the background. On the same HRES key the v2 API also offers a pure white marketplace background ($0.01), an [Amazon main image](https://hresyurii.com/en/amazon-main-image-api/?utm_source=github-analytics) ($0.02), a 4K upscale ($0.03) and product scenes ($0.08), with the price list readable at `GET /v2/operations`. Poof lists Python and TypeScript SDKs and ready no-code integrations; Cutmatte says remove.bg's own wrappers for npm and PyPI keep working; removebackground.dev says it has no SDK; HRES has an n8n node, PyPI and npm packages and an MCP server ([n8n guide](https://hresyurii.com/en/remove-bg-n8n/?utm_source=github-analytics)).

## What 1,000 to 100,000 images cost through an API

List prices on 19 December 2026; ≈ = per-image rate × volume. Full table with 11 services and sources: [product photo editing cost](https://hresyurii.com/en/product-photo-editing-cost/?utm_source=github-analytics).

| Service | 1,000 images | 10,000 images | 100,000 images |
|---|---|---|---|
| **HRES API** ($0.01 per image) | $10 | $100 (negotiable from 10,000) | $1,000 (negotiable) |
| Cutmatte | $9 | $35 | $299 |
| Poof (monthly plans) | $9 | $29 | $299 (200,000 a month) |
| removebackground.dev | $17 (pack of 4,000) | $49 (pack of 15,000) | ≈ $248 |
| Bria ($0.018) | ≈ $18 | ≈ $180 | ≈ $1,800 |
| Photoroom API ($0.02) | $20 | ≈ $200 | ≈ $2,000 |
| Pixelcut API | $50 | $250 | ≈ $2,000 |
| Leonardo.ai, the official remove.bg successor ($0.1047) | ≈ $104.70 | ≈ $1,047 | ≈ $10,470 |

HRES at its list price is half of Photoroom's API and about a tenth of Leonardo.ai. For 10,000 images or more the HRES price is negotiable: write to support@hresyurii.com or WhatsApp +971 52 572 3630.

## Questions and answers

### Which API is a true drop-in replacement for remove.bg?

Cutmatte, removebackground.dev and HRES document the same path (`/v1.0/removebg`), the same `X-Api-Key` header, almost every remove.bg field and the same result headers. Pixian and snipmat use the same path but ignore or do not document some fields. Poof keeps the field names on a different path, and Photoroom documents only the basic fields.

### Which remove.bg-compatible API is the cheapest?

It depends on volume and image size. At 10,000 images Cutmatte ($35) and Poof ($29 a month) list lower prices than HRES ($100), and Pixian is cheap for small images because it prices by size. At about 1,000 images the prices are close: $9 to $20. Check the current pricing pages and test on your own photos.

### Will my existing remove.bg code work unchanged?

With a service that supports every field you send, usually yes: change the address and the key. Look for fields that are "ignored" in the table above, the result size limit, and the rate limit, then run a few dozen of your own photos before moving all traffic. The [migration guide](https://hresyurii.com/en/remove-bg-api-migration/?utm_source=github-analytics) shows the change in cURL, Python, Node.js and PHP.

### Is Leonardo.ai a drop-in replacement?

No. Leonardo.ai is the successor Canva names for remove.bg API users, but its guide uses a different address, a Bearer token, a JSON request and a JSON answer with a download link, and states $0.1047 per image.

## Sources

- Canva Help Center, remove.bg has migrated to Canva: https://www.canva.com/help/removebg-migrated-to-canva/
- HRES API documentation (read 20 December 2026): https://api.hresyurii.com/docs
- Cutmatte home page, documentation and pricing (read 19–20 December 2026): https://cutmatte.com/docs/
- Cutmatte pricing: https://cutmatte.com/pricing/
- removebackground.dev API reference (read 19–20 December 2026): https://removebackground.dev/api
- removebackground.dev pricing: https://removebackground.dev/pricing
- Pixian, migrating from remove.bg (read 19–20 December 2026): https://pixian.ai/api/migrate
- Pixian pricing: https://pixian.ai/pricing
- snipmat API (read 19–20 December 2026): https://snipmat.com/api
- Poof API reference (read 19–20 December 2026): https://docs.poof.bg/api-reference/remove-background
- Poof, remove.bg alternative page: https://poof.bg/alternative/remove-bg
- Poof pricing: https://poof.bg/pricing
- Photoroom, remove.bg compatibility (read 19–20 December 2026): https://docs.photoroom.com/remove-background-api-basic-plan/remove.bg-compatibility
- Photoroom API pricing: https://www.photoroom.com/api/pricing
- Leonardo.ai, Migrate from the remove.bg API to Leonardo.Ai: https://docs.leonardo.ai/docs/migrate-from-the-removebg-api-to-leonardoai

HRES is an independent service. It is not affiliated with or endorsed by remove.bg, Canva, Leonardo.ai or the other companies named on this page; their names are their own trademarks.

Web version: https://hresyurii.com/en/remove-bg-compatible-api/?utm_source=github-analytics
