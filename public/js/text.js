// Names compare without case: "ana" and "Ana" are the same person.
export const sameName = (a, b) => a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es');

// Splits a wish into plain text and links. Only http and https become links;
// everything else, including "javascript:" or HTML, stays plain text.

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?)\]]+$/;

export function safeUrl(candidate) {
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export function splitLinks(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    // "Mira https://x.com/libro." should not link the final dot.
    const raw = match[0].replace(TRAILING_PUNCTUATION, '');
    const href = safeUrl(raw);
    if (!href) continue;
    if (match.index > last) parts.push({ type: 'text', value: text.slice(last, match.index) });
    parts.push({ type: 'link', href, value: raw });
    last = match.index + raw.length;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}
