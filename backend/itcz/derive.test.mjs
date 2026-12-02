import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deriveITCZ } from './derive.mjs';

test('derives and validates all windows from complete precipitation batches', async (t) => {
  const dates = Array.from({ length: 8 }, (_, i) => `2026-08-0${i + 1}`);
  t.mock.method(globalThis, 'setTimeout', (callback) => queueMicrotask(callback));
  t.mock.method(globalThis, 'fetch', async (url) => {
    const latitudes = new URL(url).searchParams.get('latitude').split(',').map(Number);
    return Response.json(latitudes.map((latitude) => ({
      daily: {
        time: dates,
        precipitation_sum: [...Array(7).fill(latitude === 10 ? 20 : 0), 500],
      },
    })));
  });

  const data = await deriveITCZ({ clim: [[-180, 10], [180, 10]] });
  assert.equal(data.latest_day, '2026-08-07');
  const expected = Array.from({ length: 72 }, (_, i) => [-180 + i * 5, 10]);
  for (const axis of Object.values(data.windows)) assert.deepEqual(axis, expected);

  const directory = await mkdtemp(join(tmpdir(), 'itcz-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, 'itcz.json');
  const validator = fileURLToPath(new URL('./validate.mjs', import.meta.url));
  await writeFile(path, JSON.stringify(data));
  const valid = spawnSync(process.execPath, [validator, path], { encoding: 'utf8' });
  assert.equal(valid.status, 0, valid.stderr);

  data.windows[7] = [];
  await writeFile(path, JSON.stringify(data));
  const invalid = spawnSync(process.execPath, [validator, path], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /at least two points in the 7-day window/);
});

test('rejects an incomplete batch', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  await assert.rejects(deriveITCZ(), /Incomplete precipitation batch/);
});
