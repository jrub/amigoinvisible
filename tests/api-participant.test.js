import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  testApi, newLink, createGroup, join, answer, FAMILY, ENCRYPTED_WISHES,
} from './helpers.js';
import { encryptText } from '../public/js/crypto.js';

async function groupWithLink() {
  const api = testApi();
  const link = await newLink();
  await createGroup(api.call, link);
  return { ...api, link };
}

const read = (call, link, headers = { 'x-proof': link.proof }) =>
  call('GET', `/api/groups/${link.id}`, { headers });

test('a group can only be read with the proof from its link', async () => {
  const { call, link } = await groupWithLink();
  assert.equal((await read(call, link, {})).status, 403);
  assert.equal((await read(call, link, { 'x-proof': (await newLink()).proof })).status, 403);
  const other = await newLink();
  assert.equal((await read(call, other, { 'x-proof': other.proof })).status, 404);
  const ok = await read(call, link);
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.people.map((p) => p.name), FAMILY);
  assert.equal(ok.body.me, null);
});

test('a name can be claimed only once and then shows as joined', async () => {
  const { call, link } = await groupWithLink();
  const phone = await join(call, link, 2);
  assert.ok(phone['x-pass']);
  const again = await call('POST', `/api/groups/${link.id}/claim`, {
    headers: { 'x-proof': link.proof }, body: { person: 2 },
  });
  assert.equal(again.status, 409);
  const view = await read(call, link);
  assert.deepEqual(view.body.people.map((p) => p.joined), [false, false, true, false, false]);
});

test('before answering you see neither your draw nor the range', async () => {
  const { call, link } = await groupWithLink();
  const ana = await join(call, link, 2);
  const pepe = await join(call, link, 1);
  await answer(call, link, pepe, [10, 30]);
  const view = await read(call, link, ana);
  assert.equal(view.body.me.name, 'Ana');
  assert.equal(view.body.me.answer, null);
  assert.equal(view.body.me.giftee, undefined);
  assert.equal(view.body.me.range, undefined);
});

test('after answering you see whom you give to and how many have answered', async () => {
  const { call, link, store } = await groupWithLink();
  const pairs = await store.get(`groups/${link.id}/draw`);
  const ana = await join(call, link, 2);
  assert.equal((await answer(call, link, ana, [20, 40])).status, 204);

  const view = await read(call, link, ana);
  assert.equal(view.body.me.giftee.name, pairs.Ana);
  assert.equal(view.body.me.giftee.wishes, null, 'giftee has not answered yet');
  assert.deepEqual(view.body.me.range, { answered: 1, total: 5 }, 'too few answers to show amounts');
  assert.deepEqual(view.body.me.answer, { min: 20, max: 40, wishes: ENCRYPTED_WISHES });
});

test('you see your giftee\'s wishes once they answer, and their later changes', async () => {
  const { call, link, store } = await groupWithLink();
  const pairs = await store.get(`groups/${link.id}/draw`);
  const giftee = FAMILY.indexOf(pairs.Ana);
  const ana = await join(call, link, 2);
  const them = await join(call, link, giftee);
  await answer(call, link, ana);
  await answer(call, link, them, [10, 20], 'B'.repeat(30));
  assert.equal((await read(call, link, ana)).body.me.giftee.wishes, 'B'.repeat(30));
  await answer(call, link, them, [10, 20], 'C'.repeat(30));
  assert.equal((await read(call, link, ana)).body.me.giftee.wishes, 'C'.repeat(30));
});

test('nobody learns anyone else\'s draw', async () => {
  const { call, link, store } = await groupWithLink();
  const pairs = await store.get(`groups/${link.id}/draw`);
  const phones = [];
  for (let person = 0; person < FAMILY.length; person++) {
    phones.push(await join(call, link, person));
    await answer(call, link, phones[person]);
  }
  for (let person = 0; person < FAMILY.length; person++) {
    const { body } = await read(call, link, phones[person]);
    assert.equal(body.me.giftee.name, pairs[FAMILY[person]]);
    // The only draw information in the response is your own giftee.
    const text = JSON.stringify(body);
    assert.equal(text.split('"giftee"').length - 1, 1);
    assert.ok(!text.includes('"draw"'));
  }
  const anonymous = await read(call, link);
  assert.ok(!JSON.stringify(anonymous.body).includes('giftee'));
});

test('a wrong or missing pass is not accepted', async () => {
  const { call, link } = await groupWithLink();
  const ana = await join(call, link, 2);
  const impostor = { ...ana, 'x-pass': 'not-the-pass' };
  assert.equal((await read(call, link, impostor)).body.passRejected, true);
  assert.equal((await answer(call, link, impostor)).status, 403);
  assert.equal((await answer(call, link, { 'x-proof': link.proof })).status, 403);
});

test('budgets must be whole euros, and wishes must arrive encrypted', async () => {
  const { call, link } = await groupWithLink();
  const ana = await join(call, link, 2);
  for (const budget of [[10.5, 20], [-1, 20], [30, 20], ['10', '20'], [null, 20]]) {
    assert.equal((await answer(call, link, ana, budget)).status, 400, JSON.stringify(budget));
  }
  assert.equal((await answer(call, link, ana, [10, 20], 'un libro <script>')).status, 400);
  assert.equal((await answer(call, link, ana, [10, 20], 'A'.repeat(13000))).status, 400);
});

test('five full-length wishes fit, even in a script that takes 3 bytes a character', async () => {
  const { call, link } = await groupWithLink();
  const ana = await join(call, link, 2);
  const wishes = Array.from({ length: 5 }, () => '漢'.repeat(350));
  const encrypted = await encryptText(link.key, JSON.stringify(wishes));
  assert.equal((await answer(call, link, ana, [10, 20], encrypted)).status, 204);
});

test('the range uses the medians of everyone who answered', async () => {
  const { call, link } = await groupWithLink();
  const budgets = [[10, 20], [20, 40], [30, 50], [100, 200]];
  const phones = [];
  for (const [person, budget] of budgets.entries()) {
    phones.push(await join(call, link, person));
    await answer(call, link, phones[person], budget);
  }
  const { range } = (await read(call, link, phones[0])).body.me;
  assert.deepEqual(range, { min: 25, max: 45, answered: 4, total: 5 });
});

test('price limits stay hidden from the group and reach only the person answering', async () => {
  const { call } = testApi();
  const group = await newLink();
  await createGroup(call, group, { limits: { min: 5, max: 100 } });
  const anonymous = await read(call, group);
  assert.ok(!JSON.stringify(anonymous.body).includes('limits'));
  const ana = await join(call, group, 2);
  assert.deepEqual((await read(call, group, ana)).body.me.limits, { min: 5, max: 100 });
});

test('an answer beyond the price limits is refused with the limits', async () => {
  const { call } = testApi();
  const group = await newLink();
  await createGroup(call, group, { limits: { min: 5, max: 100 } });
  const ana = await join(call, group, 2);
  for (const budget of [[10, 1000], [1, 20], [200, 300], [0, 3]]) {
    const result = await answer(call, group, ana, budget);
    assert.equal(result.status, 422, JSON.stringify(budget));
    assert.deepEqual(result.body, { error: 'limits', limits: { min: 5, max: 100 } });
  }
  assert.equal((await answer(call, group, ana, [5, 100])).status, 204);
});
