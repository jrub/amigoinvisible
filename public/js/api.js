// Talks to our own API. A failed connection becomes an OfflineError so every
// screen can offer "try again" without losing what was typed.

export class OfflineError extends Error {}

export async function request(method, path, { headers = {}, body } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      cache: 'no-store',
      headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new OfflineError();
  }
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: response.status, body: data };
}
