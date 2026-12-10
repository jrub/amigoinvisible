import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  testApi, newLink, createGroup, join, answer, SITE_KEY, FAMILY,
} from './helpers.js';

async function groupWithLink() {
  const api = testApi();
  const link = await newLink();
  await createGroup(api.call, link);
  return { ...api, link };
}

const organizerView = (call, link, siteKey = SITE_KEY) =>
  call('GET', `/api/groups/${link.id}/organizer`, {
    headers: { 'x-proof': link.proof, 'x-site-key': siteKey },
  });

test('the organizer view needs both the link and the site key', async () => {
  const { call, link } = await groupWithLink();
  assert.equal((await organizerView(call, link, 'wrong')).status, 403);
  const noProof = await call('GET', `/api/groups/${link.id}/organizer`, {
    headers: { 'x-site-key': SITE_KEY },
  });
  assert.equal(noProof.status, 403);
  assert.equal((await organizerView(call, link)).status, 200);
});

test('the organizer sees who is missing and every wish, but never the draw', async () => {
  const { call, link } = await groupWithLink();
  const ana = await join(call, link, 2);
  await answer(call, link, ana, [20, 40], 'W'.repeat(30));
  await join(call, link, 3);

  const { body } = await organizerView(call, link);
  assert.deepEqual(body.people.map((p) => p.name), FAMILY);
  assert.deepEqual(body.people.map((p) => p.joined), [false, false, true, true, false]);
  assert.deepEqual(body.people.map((p) => p.answered), [false, false, true, false, false]);
  assert.equal(body.people[2].wishes, 'W'.repeat(30));
  // Only these fields per person: nothing about who gives to whom.
  for (const person of body.people) {
    assert.deepEqual(Object.keys(person).sort(), ['answered', 'joined', 'name', 'wishes']);
  }
});

test('unlocking frees a name: the old phone loses access and the name can be claimed again', async () => {
  const { call, link } = await groupWithLink();
  const oldPhone = await join(call, link, 2);
  await answer(call, link, oldPhone, [20, 40]);

  const wrongKey = await call('POST', `/api/groups/${link.id}/unlock`, {
    headers: { 'x-proof': link.proof, 'x-site-key': 'wrong' }, body: { person: 2 },
  });
  assert.equal(wrongKey.status, 403);

  const unlocked = await call('POST', `/api/groups/${link.id}/unlock`, {
    headers: { 'x-proof': link.proof, 'x-site-key': SITE_KEY }, body: { person: 2 },
  });
  assert.equal(unlocked.status, 204);

  const old = await call('GET', `/api/groups/${link.id}`, { headers: oldPhone });
  assert.equal(old.body.passRejected, true);

  const newPhone = await join(call, link, 2);
  const view = await call('GET', `/api/groups/${link.id}`, { headers: newPhone });
  assert.equal(view.body.me.name, 'Ana');
  assert.deepEqual(view.body.me.answer.min, 20, 'the answer survives the unlock');
});
