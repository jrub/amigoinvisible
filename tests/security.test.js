import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { splitLinks, safeUrl } from '../public/js/text.js';

const ATTACKS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'vbscript:msgbox(1)',
  '//evil.example.com',
  '" onmouseover="alert(1)',
];

test('attack payloads never become links and stay as plain text', () => {
  for (const attack of ATTACKS) {
    const parts = splitLinks(attack);
    assert.ok(parts.every((part) => part.type === 'text'), attack);
    assert.equal(parts.map((part) => part.value).join(''), attack);
  }
});

test('only http and https links are accepted', () => {
  assert.equal(safeUrl('https://www.amazon.es/dp/123'), 'https://www.amazon.es/dp/123');
  assert.equal(safeUrl('http://example.com/'), 'http://example.com/');
  for (const attack of ATTACKS) assert.equal(safeUrl(attack), null, attack);
});

test('links inside a wish are found without eating the text around them', () => {
  const parts = splitLinks('Este libro: https://amzn.eu/d/abc. ¡Gracias!');
  assert.deepEqual(parts, [
    { type: 'text', value: 'Este libro: ' },
    { type: 'link', href: 'https://amzn.eu/d/abc', value: 'https://amzn.eu/d/abc' },
    { type: 'text', value: '. ¡Gracias!' },
  ]);
});

test('a link cannot smuggle markup', () => {
  const parts = splitLinks('https://example.com/"><script>alert(1)</script>');
  const link = parts.find((part) => part.type === 'link');
  assert.ok(!link.href.includes('<') && !link.href.includes('"'));
});

test('page code never writes HTML strings or evaluates code', async () => {
  const forbidden = /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(/;
  const directory = new URL('../public/js/', import.meta.url);
  for (const file of await readdir(directory)) {
    const source = await readFile(new URL(file, directory), 'utf8');
    assert.ok(!forbidden.test(source), `${file} uses a forbidden API`);
  }
});
