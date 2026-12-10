import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SECRET_PATTERN, newSecret, deriveGroupKeys, encryptText, decryptText,
} from '../public/js/crypto.js';

test('a new secret fits in a short link', () => {
  assert.match(newSecret(), SECRET_PATTERN);
  assert.notEqual(newSecret(), newSecret());
});

test('the same link always gives the same group id and proof', async () => {
  const secret = newSecret();
  const first = await deriveGroupKeys(secret);
  const second = await deriveGroupKeys(secret);
  assert.equal(first.id, second.id);
  assert.equal(first.proof, second.proof);
  assert.notEqual(first.id, first.proof);
  assert.notEqual(first.id, (await deriveGroupKeys(newSecret())).id);
});

test('wishes survive encryption with accents, emoji and line breaks', async () => {
  const { key } = await deriveGroupKeys(newSecret());
  const wishes = JSON.stringify(['Un libro de cocina 🍳', 'Bufanda\ncon ñ y acentos: áéíóú']);
  const encrypted = await encryptText(key, wishes);
  assert.ok(!encrypted.includes('libro'));
  assert.equal(await decryptText(key, encrypted), wishes);
});

test('encrypting the same text twice gives different results', async () => {
  const { key } = await deriveGroupKeys(newSecret());
  assert.notEqual(await encryptText(key, 'hola'), await encryptText(key, 'hola'));
});

test('another group\'s key cannot read the wishes', async () => {
  const mine = await deriveGroupKeys(newSecret());
  const other = await deriveGroupKeys(newSecret());
  const encrypted = await encryptText(mine.key, 'secreto');
  await assert.rejects(decryptText(other.key, encrypted));
});

test('altered text is rejected', async () => {
  const { key } = await deriveGroupKeys(newSecret());
  const encrypted = await encryptText(key, 'secreto');
  const altered = encrypted.slice(0, -2) + (encrypted.endsWith('AA') ? 'BB' : 'AA');
  await assert.rejects(decryptText(key, altered));
});
