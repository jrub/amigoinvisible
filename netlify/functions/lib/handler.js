// The API. Readable records in the store (names, couples, budgets, the draw)
// let the deployment owner check things by hand; wishes arrive encrypted
// and stay that way.
//
// Store layout for a group <id>:
//   groups/<id>/settings   name, organizer, people, couples, proof fingerprint
//   groups/<id>/draw       who gives to whom, by name (kept apart on purpose)
import { draw, isValidDraw } from './draw.js';
import { fingerprint, matches } from './auth.js';

const MAX_BODY = 16 * 1024;
const ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const PROOF_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

const keys = {
  settings: (id) => `groups/${id}/settings`,
  draw: (id) => `groups/${id}/draw`,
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

function validateGroup(body) {
  const name = cleanText(body.name, 40);
  const organizer = cleanText(body.organizer, 30);
  if (!name) throw new HttpError(400, 'invalid', { field: 'name' });
  if (!organizer) throw new HttpError(400, 'invalid', { field: 'organizer' });

  const people = Array.isArray(body.people) ? body.people.map((p) => cleanText(p, 30)) : [];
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
  return { name, organizer, people, couples: indexCouples };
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
      proofFingerprint: await fingerprint(body.proof),
      createdAt: new Date().toISOString(),
    });
    return json(201, { ok: true });
  }

  const routes = [
    ['POST', /^\/api\/site-key$/, checkSiteKey],
    ['POST', /^\/api\/groups$/, createGroup],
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
