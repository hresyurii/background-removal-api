# HRES API clients — background removal and product photos

Libraries, a command-line tool and an MCP server for the [HRES API](https://api.hresyurii.com):
remove backgrounds, put products on pure white, place them in AI scenes.

**Compatible with the remove.bg API.** remove.bg's self-service API closed on 1 December 2026; code written
for it works with HRES after changing the address and the key. HRES is not affiliated with remove.bg.

* **API key:** <https://api.hresyurii.com/keys?src=dev-github&n=1> — the first key comes with 50 free test
  photos (background removal and white background; those photos carry a small hresyurii.com mark).
* **Price:** 1,000 credits = $10. Background removal or white background is 1 credit ($0.01 a photo, any size),
  a scene is 8 credits. Errors are never charged.
* **API docs:** [remove.bg-compatible v1](https://api.hresyurii.com) · [v2 jobs and batches](https://api.hresyurii.com/v2/docs)

## Migrate from remove.bg

Which APIs accept the remove.bg request, what fields and limits each supports, and what 1,000–100,000 images cost: [remove.bg-compatible APIs compared (December 2026)](docs/remove-bg-compatible-apis-2026.md).

Plain HTTP: change the address and the key, keep everything else.

```diff
-curl -H "X-Api-Key: $REMOVE_BG_KEY" -F image_file=@photo.jpg -F size=auto https://api.remove.bg/v1.0/removebg -o no-bg.png
+curl -H "X-Api-Key: $HRES_API_KEY"  -F image_file=@photo.jpg -F size=auto https://api.hresyurii.com/v1.0/removebg -o no-bg.png
```

Popular client libraries: change the import and the key. Method names and options stay.

| You use | Change to |
|---|---|
| Python [`removebg`](https://pypi.org/project/removebg/) | `from hres import RemoveBg` |
| npm [`remove.bg`](https://www.npmjs.com/package/remove.bg) | `from 'hres-background-removal'` (`removeBackgroundFromImageFile`, `…Url`, `…Base64`) |
| PHP [`mtownsend/remove-bg`](https://packagist.org/packages/mtownsend/remove-bg) | `use Hres\RemoveBg;` |

What is different (check before you switch):

* results are up to 10 MP (WebP up to 4 MP); input up to 22 MB / 50 MP, at least 256×256 px;
* `add_shadow` and the other shadow options are accepted, but **no shadow is drawn**;
* about 30 photos a minute per key; extra requests wait in a queue, `429` only when it is over a minute long;
* `size` has the same values and default (`preview`) as remove.bg, but every size costs the same 1 credit, so pass `size=auto`.

## Python

```bash
pip install hres
```

```python
from hres import Client

client = Client("hres_...")  # or set HRES_API_KEY
client.remove_background("photo.jpg").save("no-bg.png")
client.white_background("photo.jpg").save("white.jpg")
client.scene("photo.jpg").save("scene.png")  # 8 credits
```

More: [python/README.md](python/README.md)

## JavaScript / TypeScript (Node 18.3+)

```bash
npm install hres-background-removal
```

```js
import {Client} from 'hres-background-removal';

const client = new Client({apiKey: process.env.HRES_API_KEY});
await (await client.removeBackground('photo.jpg')).save('no-bg.png');
await (await client.whiteBackground('photo.jpg')).save('white.jpg');
```

More: [js/README.md](js/README.md)

## PHP (7.4+, no dependencies)

```bash
composer require hres/background-removal
```

```php
$client = new Hres\Client(getenv('HRES_API_KEY'));
$client->removeBackground('photo.jpg', ['size' => 'auto'])->save('no-bg.png');
$client->whiteBackground('photo.jpg')->save('white.jpg');
$client->scene('photo.jpg')->save('scene.png'); // 8 credits
```

Coming from `mtownsend/remove-bg`:

```php
use Hres\RemoveBg; // was: use Mtownsend\RemoveBg\RemoveBg;

$removebg = new RemoveBg(getenv('HRES_API_KEY'));
$removebg->file('photo.jpg')->body(['size' => 'auto'])->save('no-bg.png');
```

Or keep that package and set `$removebg->endpoint = 'https://api.hresyurii.com/v1.0/removebg';`.

## Command line

```bash
export HRES_API_KEY=hres_...
npx -y hres-background-removal photo.jpg          # photo-no-bg.png
npx -y hres-background-removal white *.jpg        # <name>-white.jpg
npx -y hres-background-removal scene photo.jpg    # photo-scene.png, 8 credits
npx -y hres-background-removal account
```

The Python package installs the same `hres` command. The flags follow the remove.bg CLI
(`--output-directory`, `--size`, `--format`, `--bg-color`, `--confirm-batch-over`, …); finished files are skipped,
so an interrupted batch can simply be run again. `hres --help` lists everything.

## MCP server (Claude, Cursor and other assistants)

Tools: `remove_background`, `white_background`, `scene`, `list_scenes`, `account`.

* **Claude Desktop:** download `hres-mcp.mcpb` from the [latest release](https://github.com/hresyurii/background-removal-api/releases/latest), open it and paste your key.
* **Claude plugin** (the same server plus a skill for product photos, in [claude-plugin](claude-plugin/)): run `/plugin marketplace add hresyurii/background-removal-api`, then `/plugin install hres-product-photos@hres`. Claude Code asks for your key when you enable it.
* **Claude Code:**

```bash
claude mcp add hres -e HRES_API_KEY=hres_... -- npx -y hres-mcp
```

* **Cursor and other clients** (`mcp.json`):

```json
{"mcpServers": {"hres": {"command": "npx", "args": ["-y", "hres-mcp"],
  "env": {"HRES_API_KEY": "hres_..."}}}}
```

More: [mcp/README.md](mcp/README.md)

## Support

support@hresyurii.com or an issue here. MIT licence. HRES is run by YURII HRES TRADING L.L.C. SP.
