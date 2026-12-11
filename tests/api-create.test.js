import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testApi, newLink, createGroup, SITE_KEY, FAMILY } from './helpers.js';

test('creating a group needs the right site key', async () => {
  const { call } = testApi();
  const link = await newLink();
  const noKey = await call('POST', '/api/groups', { body: { id: link.id } });
  assert.equal(noKey.status, 403);
  const wrong = await call('POST', '/api/site-key', { headers: { 'x-site-key': 'nope' } });
  assert.equal(wrong.status, 403);
  const right = await call('POST', '/api/site-key', { headers: { 'x-site-key': SITE_KEY } });
  assert.equal(right.status, 204);
});

test('without a configured site key nobody can create groups', async () => {
  const { call } = testApi('');
  const result = await call('POST', '/api/site-key', { headers: { 'x-site-key': '' } });
  assert.equal(result.status, 403);
});

test('a valid group is created once, and its draw is stored readable and valid', async () => {
  const { call, store } = testApi();
  const link = await newLink();
  assert.equal((await createGroup(call, link)).status, 201);
  assert.equal((await createGroup(call, link)).status, 409);

  const pairs = await store.get(`groups/${link.id}/draw`);
  assert.deepEqual(Object.keys(pairs).sort(), [...FAMILY].sort());
  assert.deepEqual(Object.values(pairs).sort(), [...FAMILY].sort());
  for (const [giver, receiver] of Object.entries(pairs)) assert.notEqual(giver, receiver);
  assert.notEqual(pairs.Carmen, 'Pepe');
  assert.notEqual(pairs.Pepe, 'Carmen');

  const settings = await store.get(`groups/${link.id}/settings`);
  assert.deepEqual(settings.people, FAMILY);
  assert.ok(!JSON.stringify(settings).includes(link.proof), 'the proof itself is never stored');
});

test('invalid groups are rejected', async () => {
  const { call } = testApi();
  const cases = [
    { people: ['Carmen', 'Pepe'] },
    { people: ['Carmen', 'carmen', 'Pepe'] },
    { people: ['Carmen', 'Pepe', ''] },
    { name: '' },
    { name: 'x'.repeat(41) },
    { name: 'Familia\u0000' },
    { organizer: 'x'.repeat(26), people: ['x'.repeat(26), 'Pepe', 'Luis'] },
    { people: ['Carmen', 'Pepe', 'Nombre muy muy largo compuesto'] },
    { couples: [['Carmen', 'Nadie']] },
    { couples: [['Carmen', 'Carmen']] },
  ];
  for (const overrides of cases) {
    const result = await createGroup(call, await newLink(), overrides);
    assert.equal(result.status, 400, JSON.stringify(overrides));
  }
});

test('an impossible draw names the people left without options', async () => {
  const { call } = testApi();
  const result = await createGroup(call, await newLink(), {
    people: ['Ana', 'Luis', 'Pepe', 'Marta'],
    couples: [['Ana', 'Luis'], ['Ana', 'Pepe'], ['Luis', 'Pepe']],
  });
  assert.equal(result.status, 422);
  assert.ok(result.body.stuck.length > result.body.options.length);
  assert.ok(result.body.stuck.every((name) => ['Ana', 'Luis', 'Pepe'].includes(name)));
  assert.deepEqual(result.body.options, ['Marta']);
});

test('oversized and malformed requests are rejected', async () => {
  const { call } = testApi();
  const headers = { 'x-site-key': SITE_KEY };
  assert.equal((await call('POST', '/api/groups', { headers, body: 'x'.repeat(20000) })).status, 413);
  assert.equal((await call('POST', '/api/groups', { headers, body: '{nope' })).status, 400);
});

test('price limits are optional, whole euros and never inverted', async () => {
  const { call } = testApi();
  for (const limits of [{ min: 5.5, max: 100 }, { min: 100, max: 5 }, { min: -1, max: null }, { max: '50' }, 'cheap', [5, 100]]) {
    const result = await createGroup(call, await newLink(), { limits });
    assert.equal(result.status, 400, JSON.stringify(limits));
    assert.equal(result.body.field, 'limits');
  }
  for (const limits of [undefined, null, { min: null, max: null }, { min: 5 }, { max: 100 }, { min: 5, max: 100 }]) {
    assert.equal((await createGroup(call, await newLink(), { limits })).status, 201, JSON.stringify(limits));
  }
});

test('price limits are stored readable with the group', async () => {
  const { call, store } = testApi();
  const link = await newLink();
  await createGroup(call, link, { limits: { min: 5, max: 100 } });
  assert.deepEqual((await store.get(`groups/${link.id}/settings`)).limits, { min: 5, max: 100 });
  const other = await newLink();
  await createGroup(call, other, { limits: { min: null, max: null } });
  assert.equal((await store.get(`groups/${other.id}/settings`)).limits, null);
});
