// Secrets are never stored: only their SHA-256 fingerprint, compared in
// constant time so response timing reveals nothing.
import { timingSafeEqual } from 'node:crypto';

export async function fingerprint(secret) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return Buffer.from(digest).toString('hex');
}

export async function matches(secret, storedFingerprint) {
  if (typeof secret !== 'string' || secret.length === 0 || secret.length > 200) return false;
  if (typeof storedFingerprint !== 'string') return false;
  const given = Buffer.from(await fingerprint(secret));
  const stored = Buffer.from(storedFingerprint);
  return given.length === stored.length && timingSafeEqual(given, stored);
}

// The personal pass a phone keeps to be recognized: 32 random bytes.
export function newPass() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
}
