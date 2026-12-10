// Shared helpers for API tests: an API on an in-memory store and a way to
// call it like the browser does.
import { createApi } from '../netlify/functions/lib/handler.js';
import { memoryStore } from '../netlify/functions/lib/store.js';
import { newSecret, deriveGroupKeys } from '../public/js/crypto.js';

export const SITE_KEY = 'test-site-key-0123456789';

export function testApi(siteKey = SITE_KEY) {
  const store = memoryStore();
  const api = createApi({ store, siteKey });
  async function call(method, path, { headers = {}, body } = {}) {
    const response = await api(new Request(`http://test${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    }));
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }
  return { store, call };
}

export async function newLink() {
  const secret = newSecret();
  return { secret, ...(await deriveGroupKeys(secret)) };
}

export const FAMILY = ['Carmen', 'Pepe', 'Ana', 'Luis', 'Marta'];

export async function createGroup(call, link, overrides = {}) {
  return call('POST', '/api/groups', {
    headers: { 'x-site-key': SITE_KEY },
    body: {
      id: link.id,
      proof: link.proof,
      name: 'Familia 2026',
      organizer: 'Carmen',
      people: FAMILY,
      couples: [['Carmen', 'Pepe']],
      ...overrides,
    },
  });
}
