// Local stand-in for Netlify, for end-to-end tests: serves public/ with the
// same security headers and runs the same API on an in-memory store.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createApi } from '../../netlify/functions/lib/handler.js';
import { memoryStore } from '../../netlify/functions/lib/store.js';

const PORT = Number(process.env.PORT ?? 8787);
const ROOT = new URL('../../public/', import.meta.url).pathname;
const api = createApi({ store: memoryStore(), siteKey: process.env.CREATE_KEY ?? 'local-test-key' });

// Keep in sync with netlify.toml.
const HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

async function serveFile(pathname, response) {
  const path = normalize(join(ROOT, pathname === '/' ? 'index.html' : pathname));
  if (!path.startsWith(ROOT)) return response.writeHead(403).end();
  try {
    const body = await readFile(path);
    response.writeHead(200, { ...HEADERS, 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404, HEADERS).end();
  }
}

createServer(async (incoming, response) => {
  const url = new URL(incoming.url, `http://localhost:${PORT}`);
  if (!url.pathname.startsWith('/api/')) return serveFile(url.pathname, response);
  const chunks = [];
  for await (const chunk of incoming) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const result = await api(new Request(url, { method: incoming.method, headers: incoming.headers, body }));
  response.writeHead(result.status, { ...HEADERS, ...Object.fromEntries(result.headers) });
  response.end(Buffer.from(await result.arrayBuffer()));
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
