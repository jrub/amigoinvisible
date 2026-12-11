// The API. Readable records in the store (names, couples, budgets, the draw)
// let the deployment owner check things by hand; wishes arrive encrypted
// and stay that way.
//
// Store layout for a group <id>:
//   groups/<id>/settings   name, organizer, people, couples, price limits, proof fingerprint
//   groups/<id>/draw       who gives to whom, by name (kept apart on purpose)
//   groups/<id>/claim/<n>  fingerprint of person n's pass
//   groups/<id>/answer/<n> person n's budget (readable) and wishes (encrypted)
import { draw, isValidDraw } from './draw.js';
import { budgetRange, isValidAmount, isValidBudget, withinLimits } from './budget.js';
import { fingerprint, matches, newPass } from './auth.js';

const MAX_BODY = 16 * 1024;
const ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const PROOF_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
// Up to 5 wishes of 350 characters, encrypted: about 7,000 characters even
// when every character takes 3 bytes (accents take 2), with room to spare.
const ENCRYPTED_PATTERN = /^[A-Za-z0-9_-]{20,12000}$/;

const keys = {
  settings: (id) => `groups/${id}/settings`,
  draw: (id) => `groups/${id}/draw`,
  claim: (id, person) => `groups/${id}/claim/${person}`,
  answer: (id, person) => `groups/${id}/answer/${person}`,
};

class HttpError extends Error {
  constructor(status, code, details = {}) {
    super(code);
    this.status = status;
    this.details = { error: code, ...details };
  }
}

const json = (status, body) => new Response(body === null ? null : JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'too-large');
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, 'invalid-json');
  }
}

// Trimmed text of 1..max characters with no control characters, or null.
function cleanText(value, max) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= 1 && text.length <= max && !CONTROL_CHARS.test(text) ? text : null;
}

const sameName = (a, b) => a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es');

// Long enough for "María de la Concepción" plus an initial; same as the page
// (organizer.js).
const MAX_NAME = 25;

function validateGroup(body) {
  const name = cleanText(body.name, 40);
  const organizer = cleanText(body.organizer, MAX_NAME);
  if (!name) throw new HttpError(400, 'invalid', { field: 'name' });
  if (!organizer) throw new HttpError(400, 'invalid', { field: 'organizer' });

  const people = Array.isArray(body.people) ? body.people.map((p) => cleanText(p, MAX_NAME)) : [];
  if (people.length < 3 || people.length > 30 || people.includes(null)) {
    throw new HttpError(400, 'invalid', { field: 'people' });
  }
  if (people.some((p, i) => people.findIndex((q) => sameName(p, q)) !== i)) {
    throw new HttpError(400, 'invalid', { field: 'people', reason: 'duplicate' });
  }

  const couples = Array.isArray(body.couples) ? body.couples : null;
  if (!couples || couples.length > 50) throw new HttpError(400, 'invalid', { field: 'couples' });
  const indexCouples = couples.map((pair) => {
    if (!Array.isArray(pair) || pair.length !== 2) throw new HttpError(400, 'invalid', { field: 'couples' });
    const [a, b] = pair.map((member) => people.indexOf(member));
    if (a < 0 || b < 0 || a === b) throw new HttpError(400, 'invalid', { field: 'couples' });
    return [a, b];
  });
  return { name, organizer, people, couples: indexCouples, limits: validateLimits(body.limits) };
}

// Optional price limits: a minimum, a maximum, both or neither (null).
function validateLimits(limits) {
  if (limits === undefined || limits === null) return null;
  if (typeof limits !== 'object' || Array.isArray(limits)) throw new HttpError(400, 'invalid', { field: 'limits' });
  const { min = null, max = null } = limits;
  const valid = (value) => value === null || isValidAmount(value);
  if (!valid(min) || !valid(max) || (min !== null && max !== null && min > max)) {
    throw new HttpError(400, 'invalid', { field: 'limits' });
  }
  return min === null && max === null ? null : { min, max };
}

async function siteKeyMatches(request, siteKey) {
  if (!siteKey) return false; // no key configured: creating groups is disabled
  return matches(request.headers.get('x-site-key'), await fingerprint(siteKey));
}

async function requireSiteKey(request, siteKey) {
  if (!(await siteKeyMatches(request, siteKey))) throw new HttpError(403, 'site-key');
}

export function createApi({ store, siteKey, random }) {
  async function checkSiteKey(request) {
    await requireSiteKey(request, siteKey);
    return json(204, null);
  }

  async function createGroup(request) {
    await requireSiteKey(request, siteKey);
    const body = await readBody(request);
    if (!ID_PATTERN.test(body.id ?? '') || !PROOF_PATTERN.test(body.proof ?? '')) {
      throw new HttpError(400, 'invalid', { field: 'link' });
    }
    const group = validateGroup(body);
    if (await store.get(keys.settings(body.id))) throw new HttpError(409, 'exists');

    const result = draw(group.people.length, group.couples, random ? { random } : undefined);
    if (!result.ok) {
      throw new HttpError(422, 'impossible', {
        stuck: result.stuck.map((i) => group.people[i]),
        options: result.options.map((i) => group.people[i]),
      });
    }
    // Independent check: never save a draw that breaks the rules.
    if (!isValidDraw(group.people.length, group.couples, result.receivers)) {
      throw new HttpError(500, 'draw-check-failed');
    }

    const names = (pair) => pair.map((i) => group.people[i]);
    await store.set(keys.draw(body.id), Object.fromEntries(
      result.receivers.map((receiver, giver) => [group.people[giver], group.people[receiver]]),
    ));
    await store.set(keys.settings(body.id), {
      name: group.name,
      organizer: group.organizer,
      people: group.people,
      couples: group.couples.map(names),
      limits: group.limits,
      proofFingerprint: await fingerprint(body.proof),
      createdAt: new Date().toISOString(),
    });
    return json(201, { ok: true });
  }

  // Every group request must prove it comes from someone with the link.
  async function loadGroup(request, id) {
    const settings = await store.get(keys.settings(id));
    if (!settings) throw new HttpError(404, 'not-found');
    if (!(await matches(request.headers.get('x-proof'), settings.proofFingerprint))) {
      throw new HttpError(403, 'proof');
    }
    return settings;
  }

  function personIndex(value, settings) {
    const person = Number(value);
    if (!Number.isInteger(person) || person < 0 || person >= settings.people.length) {
      throw new HttpError(400, 'invalid', { field: 'person' });
    }
    return person;
  }

  // Who is asking: their number, null if anonymous, or -1 if the pass is
  // not valid (for example after the organizer unlocked their name).
  async function identify(request, id, settings) {
    const header = request.headers.get('x-person');
    if (header === null) return null;
    const person = personIndex(header, settings);
    const claim = await store.get(keys.claim(id, person));
    const valid = claim && await matches(request.headers.get('x-pass'), claim.passFingerprint);
    return valid ? person : -1;
  }

  async function claimedPeople(id) {
    const claimKeys = await store.list(`groups/${id}/claim/`);
    return new Set(claimKeys.map((key) => Number(key.split('/').pop())));
  }

  const loadAnswers = (id, settings) =>
    Promise.all(settings.people.map((_, person) => store.get(keys.answer(id, person))));

  async function readGroup(request, id) {
    const settings = await loadGroup(request, id);
    const claimed = await claimedPeople(id);
    const view = {
      name: settings.name,
      organizer: settings.organizer,
      people: settings.people.map((name, person) => ({ name, joined: claimed.has(person) })),
      me: null,
    };
    const person = await identify(request, id, settings);
    if (person === -1) return json(200, { ...view, passRejected: true });
    if (person === null) return json(200, view);

    const answers = await loadAnswers(id, settings);
    const mine = answers[person];
    view.me = {
      person,
      name: settings.people[person],
      answer: mine && { min: mine.min, max: mine.max, wishes: mine.wishes },
    };
    // Price limits stay hidden: only the phone that answers gets them, to
    // explain itself if someone goes beyond them.
    if (settings.limits) view.me.limits = settings.limits;
    // Whom you give to, and the range, only after you have answered: the
    // range must never bias your own budget.
    if (mine) {
      const pairs = await store.get(keys.draw(id));
      const gifteeName = pairs[settings.people[person]];
      const giftee = settings.people.indexOf(gifteeName);
      view.me.giftee = { name: gifteeName, wishes: answers[giftee]?.wishes ?? null };
      const budgets = answers.filter(Boolean).map((answer) => [answer.min, answer.max]);
      view.me.range = budgetRange(budgets, settings.people.length);
    }
    return json(200, view);
  }

  async function claimName(request, id) {
    const settings = await loadGroup(request, id);
    const person = personIndex((await readBody(request)).person, settings);
    if (await store.get(keys.claim(id, person))) throw new HttpError(409, 'taken');
    const pass = newPass();
    await store.set(keys.claim(id, person), {
      name: settings.people[person],
      passFingerprint: await fingerprint(pass),
      claimedAt: new Date().toISOString(),
    });
    return json(201, { person, pass });
  }

  async function saveAnswer(request, id) {
    const settings = await loadGroup(request, id);
    const person = await identify(request, id, settings);
    if (person === null || person === -1) throw new HttpError(403, 'pass');
    const { min, max, wishes } = await readBody(request);
    if (!isValidBudget(min, max)) throw new HttpError(400, 'invalid', { field: 'budget' });
    if (!withinLimits(min, max, settings.limits)) {
      throw new HttpError(422, 'limits', { limits: settings.limits });
    }
    if (typeof wishes !== 'string' || !ENCRYPTED_PATTERN.test(wishes)) {
      throw new HttpError(400, 'invalid', { field: 'wishes' });
    }
    await store.set(keys.answer(id, person), {
      name: settings.people[person],
      min,
      max,
      wishes,
      updatedAt: new Date().toISOString(),
    });
    return json(204, null);
  }

  // Organizer view: who is missing and everyone's wishes. Never the draw.
  async function readAsOrganizer(request, id) {
    const settings = await loadGroup(request, id);
    await requireSiteKey(request, siteKey);
    const claimed = await claimedPeople(id);
    const answers = await loadAnswers(id, settings);
    return json(200, {
      people: settings.people.map((name, person) => ({
        name,
        joined: claimed.has(person),
        answered: Boolean(answers[person]),
        wishes: answers[person]?.wishes ?? null,
      })),
    });
  }

  // Frees a name whose phone no longer recognizes its owner.
  async function unlock(request, id) {
    const settings = await loadGroup(request, id);
    await requireSiteKey(request, siteKey);
    const person = personIndex((await readBody(request)).person, settings);
    await store.delete(keys.claim(id, person));
    return json(204, null);
  }

  const routes = [
    ['POST', /^\/api\/site-key$/, checkSiteKey],
    ['POST', /^\/api\/groups$/, createGroup],
    ['GET', /^\/api\/groups\/([A-Za-z0-9_-]{22})$/, readGroup],
    ['POST', /^\/api\/groups\/([A-Za-z0-9_-]{22})\/claim$/, claimName],
    ['PUT', /^\/api\/groups\/([A-Za-z0-9_-]{22})\/answer$/, saveAnswer],
    ['GET', /^\/api\/groups\/([A-Za-z0-9_-]{22})\/organizer$/, readAsOrganizer],
    ['POST', /^\/api\/groups\/([A-Za-z0-9_-]{22})\/unlock$/, unlock],
  ];

  return async function handle(request) {
    const { pathname } = new URL(request.url);
    try {
      for (const [method, pattern, route] of routes) {
        const match = pathname.match(pattern);
        if (match && request.method === method) return await route(request, ...match.slice(1));
      }
      return json(404, { error: 'not-found' });
    } catch (error) {
      if (error instanceof HttpError) return json(error.status, error.details);
      console.error(error.message); // never log request bodies: they carry names
      return json(500, { error: 'server' });
    }
  };
}
