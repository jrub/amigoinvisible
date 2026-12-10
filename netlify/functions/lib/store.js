// Storage behind a tiny interface, so the API can run on Netlify Blobs in
// production and on an in-memory map in tests and the local test server.

export function memoryStore() {
  const data = new Map();
  return {
    async get(key) { return data.has(key) ? structuredClone(data.get(key)) : null; },
    async set(key, value) { data.set(key, structuredClone(value)); },
    async delete(key) { data.delete(key); },
    async list(prefix) { return [...data.keys()].filter((key) => key.startsWith(prefix)); },
  };
}

// Imported lazily so tests never need the Netlify package.
export async function blobsStore(name) {
  const { getStore } = await import('@netlify/blobs');
  const store = getStore({ name, consistency: 'strong' });
  return {
    get: (key) => store.get(key, { type: 'json' }),
    set: (key, value) => store.setJSON(key, value),
    delete: (key) => store.delete(key),
    async list(prefix) {
      const { blobs } = await store.list({ prefix });
      return blobs.map((blob) => blob.key);
    },
  };
}
