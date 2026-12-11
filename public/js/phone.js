// What this phone remembers. Local storage keeps the personal pass for each
// group (never a cookie, never sent anywhere but our API). The site key is
// kept only while the tab is open.

const PASSES = 'amigoinvisible.passes';
const SITE_KEY = 'amigoinvisible.siteKey';
const REVEALED = 'amigoinvisible.revealed';
const draftKey = (groupId) => `amigoinvisible.draft.${groupId}`;

// Storage can be unavailable (private browsing, blocked by settings).
function read(storage, key, fallback) {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(storage, key, value) {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    // Nothing to do: the app still works, it just will not remember.
  }
}

export const phone = {
  pass: (groupId) => read(localStorage, PASSES, {})[groupId] ?? null,
  savePass(groupId, person, pass) {
    write(localStorage, PASSES, { ...read(localStorage, PASSES, {}), [groupId]: { person, pass } });
  },
  forgetPass(groupId) {
    const passes = read(localStorage, PASSES, {});
    delete passes[groupId];
    write(localStorage, PASSES, passes);
  },

  // What was typed but not sent yet, so an interruption loses nothing.
  draft: (groupId) => read(localStorage, draftKey(groupId), {}),
  saveDraft: (groupId, draft) => write(localStorage, draftKey(groupId), draft),
  clearDraft: (groupId) => write(localStorage, draftKey(groupId), null),

  // Who has already seen whom they give to, per group, so the button can
  // say "¿Recuerdas…?" the next times. Kept with the person, in case the
  // phone is later used by someone else in the group (after an unlock).
  revealed: (groupId, person) => read(localStorage, REVEALED, {})[groupId] === person,
  saveRevealed(groupId, person) {
    write(localStorage, REVEALED, { ...read(localStorage, REVEALED, {}), [groupId]: person });
  },

  siteKey: () => read(sessionStorage, SITE_KEY, null),
  saveSiteKey: (key) => write(sessionStorage, SITE_KEY, key),
  forgetSiteKey: () => write(sessionStorage, SITE_KEY, null),
};
