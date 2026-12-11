// Entry point: decides what to show from the part of the link after "#".
//   (nothing)  → you need a link
//   #crear     → create a group (organizer)
//   #<secret>  → a group
//   #<secret>/organizar → the organizer's view of a group

import { copy } from './copy.js';
import { SECRET_PATTERN } from './crypto.js';
import { el } from './dom.js';
import { start, title, button, withIcon, infoScreen, loadingScreen } from './ui.js';
import { openGroup } from './participant.js';
import { openCreate, ORGANIZE } from './organizer.js';

// Opened without a group link: what this is, and a way to create a group.
// Creating is secondary: whoever lands here usually has a broken link.
function landing() {
  const { noLink } = copy;
  return [
    el('div', { class: 'hero' },
      el('div', { class: 'hero-gift nudge', 'aria-hidden': 'true' }),
      title(noLink.title),
      el('p', {}, noLink.body)),
    el('ul', { class: 'card steps' }, noLink.steps.map(({ icon, text }) => withIcon(icon, text, { tag: 'li' }))),
    button(noLink.create, () => { location.hash = 'crear'; }, { variant: 'secondary' }),
  ];
}

async function route() {
  const fragment = location.hash.slice(1);
  try {
    if (fragment === '') return start(landing);
    if (fragment === 'crear') return openCreate();
    start(loadingScreen); // a group takes a request to load
    if (SECRET_PATTERN.test(fragment)) return await openGroup(fragment);
    const [secret, page, ...rest] = fragment.split('/');
    if (SECRET_PATTERN.test(secret) && page === ORGANIZE && rest.length === 0) {
      return await openGroup(secret, { organize: true });
    }
    return start(() => infoScreen(copy.brokenLink));
  } catch (error) {
    console.error(error);
    return start(() => infoScreen(copy.error));
  }
}

window.addEventListener('hashchange', route);
route();

