# HRES Product Photos — MCP server

Lets an AI assistant (Claude, Cursor and any other MCP client) edit product photos with the
[HRES API](https://api.hresyurii.com): "remove the background of everything in this folder".

| Tool | What it does | Credits |
|---|---|---|
| `remove_background` | transparent PNG, or the subject on a flat colour | 1 |
| `white_background` | product on pure white, full size up to 10 MP, JPEG | 1 |
| `scene` | product in a ready-made scene or one you describe, 1024×1024 PNG | 8 |
| `list_scenes` | the ready-made scene ids | free |
| `account` | credits and free test photos left | free |

API key (50 free test photos with the first key; free photos work for background removal and white background and carry
a small hresyurii.com mark): <https://api.hresyurii.com/keys?src=dev-mcp&n=1>. 1,000 credits = $10.

## Install

**Claude Desktop:** download `hres-mcp.mcpb` from the
[latest release](https://github.com/hresyurii/background-removal-api/releases/latest), open it, paste the key.

**Claude Code:**

```bash
claude mcp add hres -e HRES_API_KEY=hres_... -- npx -y --package=github:hresyurii/background-removal-api hres-mcp
```

**Cursor, Cline, Windsurf and others** (`mcp.json`):

```json
{"mcpServers": {"hres": {"command": "npx", "args": ["-y", "--package=github:hresyurii/background-removal-api", "hres-mcp"],
  "env": {"HRES_API_KEY": "hres_..."}}}}
```

Needs Node 18.3+. No dependencies.

## What the server does with your files

* It reads only the photo you name, and only if the file really is a JPEG, PNG or WebP (checked by content), up to 22 MB.
* That photo is sent to `api.hresyurii.com`; nothing else is sent. Inputs are deleted when the job ends, results are
  kept for 24 hours.
* Results are saved next to the input file (or in `~/hres-output` for image URLs). Existing files are not overwritten
  unless the assistant passes `overwrite: true`.
* Settings: `HRES_API_KEY` (required), `HRES_OUTPUT_DIR` (folder for results of URL inputs).

Support: support@hresyurii.com. MIT licence.
