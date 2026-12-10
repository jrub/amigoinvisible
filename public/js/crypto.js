// Everything derived from the group secret, the part of the link after "#".
// Browsers never send that part to the server, so the server only ever sees
// the derived group id and membership proof, never the wishes key.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const SECRET_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text) {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

// 16 random bytes: 22 characters in the link, 128 bits nobody can guess.
export function newSecret() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
}

const hkdf = (info) => ({
  name: 'HKDF',
  hash: 'SHA-256',
  salt: new Uint8Array(0), // the secret is already uniformly random
  info: encoder.encode(`amigoinvisible/${info}`),
});

// id: finds the group on the server. proof: shows the server we have the
// link. key: encrypts the wishes and never leaves the phone.
export async function deriveGroupKeys(secret) {
  const base = await crypto.subtle.importKey(
    'raw', fromBase64Url(secret), 'HKDF', false, ['deriveBits', 'deriveKey'],
  );
  const bits = async (info, length) =>
    toBase64Url(new Uint8Array(await crypto.subtle.deriveBits(hkdf(info), base, length)));
  return {
    id: await bits('id', 128),
    proof: await bits('proof', 256),
    key: await crypto.subtle.deriveKey(
      hkdf('wishes'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    ),
  };
}

// AES-GCM with a fresh 12-byte nonce, stored in front of the ciphertext.
export async function encryptText(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(text));
  const payload = new Uint8Array(iv.length + ciphertext.byteLength);
  payload.set(iv);
  payload.set(new Uint8Array(ciphertext), iv.length);
  return toBase64Url(payload);
}

// Throws if the key is wrong or the text was altered.
export async function decryptText(key, payload) {
  const bytes = fromBase64Url(payload);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12),
  );
  return decoder.decode(plain);
}
