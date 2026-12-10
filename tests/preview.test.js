import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url));

test('the chat preview has what WhatsApp asks for', async () => {
  const html = (await read('public/index.html')).toString();
  for (const property of ['og:title', 'og:description', 'og:url', 'og:image']) {
    assert.match(html, new RegExp(`<meta property="${property}" content="[^"]+">`), property);
  }
  // Absolute URLs come from the Netlify build, which fills in the address.
  assert.match(html, /content="__SITE_URL__\/og-image\.png"/);
  assert.match((await read('netlify.toml')).toString(), /__SITE_URL__\|\$URL/);
});

test('the preview image is a 1200×630 PNG under 600 KB', async () => {
  const png = await read('public/og-image.png');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.length < 600 * 1024);
});
