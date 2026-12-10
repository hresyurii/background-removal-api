// Remove the background of every photo of a folder. Usage: HRES_API_KEY=... node batch_remove.mjs in_dir out_dir
import {existsSync, mkdirSync, readdirSync} from 'node:fs';
import {join, parse} from 'node:path';
import {Client} from 'hres-background-removal';

const [source, target] = process.argv.slice(2);
mkdirSync(target, {recursive: true});
const client = new Client();
for (const name of readdirSync(source).filter((n) => /\.(jpe?g|png|webp)$/i.test(n))) {
  const out = join(target, `${parse(name).name}-no-bg.png`);
  if (existsSync(out)) continue; // already done: a second run costs nothing
  try {
    await (await client.removeBackground(join(source, name))).save(out);
    console.log('ok', out);
  } catch (error) {
    console.error('failed', name, error.message);
    if (error.status === 402 || error.status === 403) break;
  }
}
