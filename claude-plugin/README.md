# HRES Product Photos — plugin for Claude

Edit product photos from Claude with the [HRES API](https://api.hresyurii.com/docs). Remove backgrounds, put products on pure white for marketplace listings (Amazon, eBay, Etsy, Shopify), or place them in ready-made scenes. Point Claude at one photo or a whole folder, and the results are saved next to the originals.

![HRES](logo.png)

The plugin runs the open-source HRES MCP server: [hres-mcp](https://www.npmjs.com/package/hres-mcp), pinned to version 1.0.0, with its source in [this repository](https://github.com/hresyurii/background-removal-api/tree/main/mcp). A skill tells Claude which tool fits which job.

## Setup

1. Install the plugin. You need Node.js 18.3 or later, because the server starts with `npx`.
2. Get an API key at <https://api.hresyurii.com/keys>. The first key includes 50 free test photos for background removal and white background. Results made with them carry a small hresyurii.com mark.
3. Paste the key when the plugin asks for it. Claude Code stores it in its credential store, not in a settings file.

Then ask, for example: "Put every photo in ~/Desktop/products on a white background".

## Tools

| Tool | What it does | Credits |
|---|---|---|
| `white_background` | product on pure white at full size, up to 10 MP, JPEG | 1 |
| `remove_background` | transparent PNG, or the subject on a flat colour | 1 |
| `scene` | product in a ready-made scene or one you describe, 1024×1024 PNG | 8 |
| `list_scenes` | ready-made scene ids | free |
| `account` | credits and free test photos left | free |

1 credit = $0.01, and you pay only for finished photos. For 10,000 photos and more the price is negotiable: write to support@hresyurii.com.

The HRES API also accepts the same request as the remove.bg API. Code written for remove.bg keeps working after you change the host and the key: see the [API documentation](https://api.hresyurii.com/docs).

## Privacy Policy

- The server reads only the photo you name, and only if it really is a JPEG, PNG or WebP (checked by content), up to 22 MB.
- That photo is sent over HTTPS to api.hresyurii.com, and nothing else is sent. The plugin collects no analytics.
- HRES processes photos itself, with no third-party AI service. Inputs are deleted when the job ends, and results are kept for 24 hours.
- Your API key stays on your computer and is sent only to api.hresyurii.com.
- Full policy: <https://hresyurii.com/en/privacy-policy/?utm_source=dir-claude-plugin>
- Contact: support@hresyurii.com (YURII HRES TRADING L.L.C. SP).

## Support

Email support@hresyurii.com or open an [issue](https://github.com/hresyurii/background-removal-api/issues).

## License

MIT, see [LICENSE](LICENSE).
