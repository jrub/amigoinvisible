// Entry point: decides what to show from the part of the link after "#".
//   (nothing)  → you need a link
//   #crear     → create a group (organizer)
//   #<secret>  → a group

import { copy } from './copy.js';
import { SECRET_PATTERN } from './crypto.js';
import { start, button, infoScreen } from './ui.js';
import { openGroup } from './participant.js';
import { openCreate } from './organizer.js';

async function route() {
  const fragment = location.hash.slice(1);
  try {
    if (fragment === '') {
      return start(() => infoScreen(copy.noLink,
        button(copy.noLink.create, () => { location.hash = 'crear'; }, { variant: 'quiet' })));
    }
    if (fragment === 'crear') return openCreate();
    if (SECRET_PATTERN.test(fragment)) return await openGroup(fragment);
    return start(() => infoScreen(copy.brokenLink));
  } catch (error) {
    console.error(error);
    return start(() => infoScreen(copy.error));
  }
}

window.addEventListener('hashchange', route);
route();

