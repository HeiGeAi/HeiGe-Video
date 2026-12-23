import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {localBrowser} from '../lib/local-browser.mjs';

test('an explicit file overrides the default cache and invalid paths fail closed', async () => {
  assert.equal((await localBrowser(process.execPath)).path, process.execPath);
  await assert.rejects(localBrowser(os.tmpdir()), /not a file/);
  await assert.rejects(localBrowser(process.execPath + '.missing-browser'), /not a file/);
});

test('an empty renderer cache stops before downloading a browser', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'heige-empty-cache-'));
  const cwd = process.cwd();
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), '{}');
    process.chdir(dir);
    await assert.rejects(localBrowser(null), {code: 'HEIGE_NO_CACHED_BROWSER'});
    assert.deepEqual(fs.readdirSync(dir), ['package.json']);
  } finally {
    process.chdir(cwd);
    fs.rmSync(dir, {recursive: true, force: true});
  }
});
