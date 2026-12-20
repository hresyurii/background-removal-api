# HRES Product Photos — Claude plugin (directory edition)

Edit product photos from Claude with the [HRES API](https://api.hresyurii.com/docs): remove backgrounds, put products on pure white and make Amazon main images. Point Claude at one photo or a whole folder, and the results are saved next to the originals. The plugin edits the photos you give it. It does not generate new images.

Website: [hresyurii.com](https://hresyurii.com/en/?utm_source=dir-claude-plugin)

## Before and after

Photos edited with HRES. The left photo went in, and the right one came out.

| Operation | Before | After |
|---|---|---|
| `white_background` | ![Brown leather boots on an olive backdrop](images/white-before.webp) | ![The same boots on pure white](images/white-after.webp) |
| `amazon_main_image` | ![Headphones on a light backdrop](images/amazon-before.webp) | ![The same headphones as a square main image on pure white](images/amazon-after.webp) |

The plugin has no local server: its skill tells Claude how to call the HRES API with `curl`.

## Setup

1. Get an API key at <https://api.hresyurii.com/keys>. The first key includes 50 free test photos for background removal and white background. Results made with them carry a small hresyurii.com mark.
2. Add the key to the `env` block of `~/.claude/settings.json`:

   ```json
   { "env": { "HRES_API_KEY": "your key" } }
   ```

   Or export `HRES_API_KEY` in your shell before you start Claude Code. Don't paste the key into the chat.
3. Install the plugin and ask, for example: "Put every photo in ~/Desktop/products on a white background".

Claude names the operation, the number of photos and the credits before it processes anything, and waits for your yes.

## Operations

| Operation | What it does | Credits |
|---|---|---|
| `white_background` | product on pure white at full size, up to 10 MP, JPEG | 1 |
| `amazon_main_image` | square JPEG, at least 1600 px, product about 85 % of the frame on pure #FFFFFF | 2 |
| `remove_background` | transparent PNG, or the subject on a flat colour | 1 |

1 credit = $0.01, and you pay only for finished photos. For 10,000 photos and more the price is negotiable: write to support@hresyurii.com.

The HRES API also accepts the same request as the remove.bg API. Code written for remove.bg keeps working after you change the host and the key.

## Privacy Policy

- Only the photo you name is sent, over HTTPS, to api.hresyurii.com. The plugin collects no analytics.
- HRES processes photos itself, with no third-party AI service. Inputs are deleted when the job ends, and results are kept for 24 hours.
- Your API key stays in your environment and is sent only to api.hresyurii.com.
- Full policy: <https://hresyurii.com/en/privacy-policy/?utm_source=dir-claude-plugin>
- Contact: support@hresyurii.com (YURII HRES TRADING L.L.C. SP).

## Support

Email support@hresyurii.com or open an [issue](https://github.com/hresyurii/background-removal-api/issues).

## License

MIT, see [LICENSE](LICENSE).
