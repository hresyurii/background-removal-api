# hres-background-removal — HRES API client for Node.js

Background removal, white-background product photos and AI scenes with the [HRES API](https://api.hresyurii.com).
**Compatible with the remove.bg API** (HRES is not affiliated with remove.bg). No dependencies, Node 18.3+,
ESM and CommonJS, TypeScript types.

```bash
npm install hres-background-removal
```

API key (50 free test photos with the first key): <https://api.hresyurii.com/keys?src=dev-npm&n=1>.
1,000 credits = $10; background removal or white background is 1 credit, a scene is 8.

## Use

```js
import {Client, HresError} from 'hres-background-removal';

const client = new Client({apiKey: process.env.HRES_API_KEY});

const result = await client.removeBackground('photo.jpg', {bg_color: 'white', crop: true}); // path, URL, Buffer or Blob
await result.save('out.png');

await (await client.whiteBackground('photo.jpg')).save('white.jpg');
await (await client.scene('photo.jpg', {sceneId: 'auto'})).save('scene.png');            // 8 credits
await (await client.sceneText('photo.jpg', {prompt: 'on a wooden table'})).save('s.png'); // 8 credits
console.log((await client.account()).credits.balance);
```

Errors are `HresError` (`status`, `code`, `title`, `detail`) and are never charged.

## Coming from the `remove.bg` package

Change one line and the key:

```js
import {removeBackgroundFromImageFile} from 'hres-background-removal'; // was: from 'remove.bg'

const result = await removeBackgroundFromImageFile({path: 'photo.jpg', apiKey: process.env.HRES_API_KEY,
  size: 'auto', outputFile: 'no-bg.png'});
console.log(result.creditsCharged, result.base64img.length);
```

`removeBackgroundFromImageUrl` and `removeBackgroundFromImageBase64` work the same way; errors reject with the same
`[{title, detail}]` array. Shadow options are accepted but no shadow is drawn.

## Command line

```bash
export HRES_API_KEY=hres_...
npx -y hres-background-removal photo.jpg                 # photo-no-bg.png
npx -y hres-background-removal white *.jpg --output-directory out
npx -y hres-background-removal account
```

MIT licence. Source, other languages and the MCP server: <https://github.com/hresyurii/background-removal-api>
