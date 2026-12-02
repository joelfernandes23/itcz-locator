// Local runner: derive the ITCZ and write it to the frontend's data folder.
//   node backend/itcz/run.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { deriveITCZ } from './derive.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../frontend/data/itcz.json');

const data = await deriveITCZ({
  onProgress: (done, total) => process.stderr.write(`\r  ${done}/${total} points`),
});
process.stderr.write('\n');
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(data));
console.log(
  `wrote ${out}\n  latest_day ${data.latest_day}  ` +
    Object.entries(data.windows).map(([w, a]) => `${w}d=${a.length}`).join(' ')
);
