// Screens, navigation and the few building blocks every screen uses.
// Each step is a history entry, so the phone's back button goes one step back.
import { el, icon, link, richText, replaceContent } from './dom.js';
import { copy } from './copy.js';

let screens = [];
let depth = 0;

function render(build) {
  const app = document.getElementById('app');
  replaceContent(app, build());
  window.scrollTo(0, 0);
  // Move focus to the new title, so screen readers announce the new screen.
  app.querySelector('h1')?.focus();
}

// Starts a new flow: forgets earlier steps (e.g. after sending an answer).
export function start(build) {
  screens = [build];
  depth = 0;
  history.replaceState({ depth }, '');
  render(build);
}

export function go(build) {
  depth += 1;
  screens.length = depth;
  screens[depth] = build;
  history.pushState({ depth }, '');
  render(build);
}

// Rebuilds the current step with fresh data.
export function refresh(build) {
  screens[depth] = build;
  render(build);
}

window.addEventListener('popstate', (event) => {
  const target = event.state?.depth;
  if (typeof target === 'number' && screens[target]) {
    depth = target;
    render(screens[target]);
  }
});

export const title = (text) => el('h1', { tabindex: '-1' }, text);

export function button(label, onClick, { variant = 'primary', type = 'button' } = {}) {
  const node = el('button', { type, class: `button ${variant}` }, label);
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export const backButton = () => button(copy.back, () => history.back(), { variant: 'back' });

// role="alert" makes screen readers read the message as soon as it appears,
// so showing the same text again does nothing (it would be read again).
export function alertBox() {
  const box = el('p', { class: 'alert', role: 'alert', hidden: true });
  return {
    node: box,
    show(text) {
      if (!box.hidden && box.textContent === text) return;
      box.textContent = text;
      box.hidden = false;
    },
    hide() { box.hidden = true; },
  };
}

// A password box with the usual eye on the right, to see what was typed.
const EYE = [['path', { d: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z' }], ['circle', { cx: '12', cy: '12', r: '3' }]];
const EYE_OFF = [...EYE, ['line', { x1: '3', y1: '3', x2: '21', y2: '21' }]];

export function passwordBox(input) {
  const toggle = el('button', { type: 'button', class: 'reveal', 'aria-pressed': 'false', 'aria-label': copy.password.show });
  toggle.append(icon(EYE));
  toggle.addEventListener('click', () => {
    const shown = input.type === 'password';
    input.type = shown ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(shown));
    toggle.setAttribute('aria-label', shown ? copy.password.hide : copy.password.show);
    toggle.replaceChildren(icon(shown ? EYE_OFF : EYE));
  });
  return el('div', { class: 'password' }, input, toggle);
}

// A section with a subtitle is always a card (see style.css).
export const card = (heading, ...content) =>
  el('section', { class: 'card' }, heading && el('h2', {}, heading), ...content);

// An emoji before a text. The emoji is decoration: screen readers skip it.
export const withIcon = (icon, text, { tag = 'p', className = '' } = {}) =>
  el(tag, { class: `with-icon ${className}`.trim() }, el('span', { class: 'icon', 'aria-hidden': 'true' }, icon),
    el('span', {}, text));

// "Nothing here yet": muted, fading in.
export const emptyState = (icon, text) => withIcon(icon, text, { className: 'empty appear' });

// One dot per person, filled for those done. The text next to it says the
// same in words, so screen readers skip the dots. goal marks a threshold.
export function dots(done, total, goal = 0) {
  return el('div', { class: 'dots', 'aria-hidden': 'true' },
    Array.from({ length: total }, (_, i) => el('span', {
      class: [i < done && 'done', i + 1 === goal && goal < total && 'goal'].filter(Boolean).join(' ') || null,
    })));
}

export const tags = (items) => el('ul', { class: 'tags' },
  items.map(({ text, variant }) => el('li', { class: variant ? `tag ${variant}` : 'tag' }, text)));

// Disables a button while its action runs, showing a "working" label.
export async function busy(node, label, action) {
  const original = node.textContent;
  node.disabled = true;
  node.textContent = label;
  try {
    return await action();
  } finally {
    node.disabled = false;
    node.textContent = original;
  }
}

// A modal dialog over the current screen. actions(close) returns its buttons.
let modals = 0;
export function modal(heading, content, actions) {
  const id = `modal-${++modals}`;
  const dialog = el('dialog', { 'aria-labelledby': id });
  const close = () => dialog.close();
  dialog.append(el('h2', { id }, heading), ...[content].flat(), el('div', {}, actions(close)));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// Before leaving for a link someone else wrote: where it goes and who wrote
// it. The site name is what gives a deceptive link away.
function confirmLink(url, author) {
  const site = new URL(url).hostname.replace(/^www\./, '');
  modal(copy.openLink.title, [
    el('p', {}, copy.openLink.goesTo, ' ', el('strong', {}, site), '.'),
    el('p', {}, copy.openLink.warning(author)),
  ], (close) => {
    const open = link(url, copy.openLink.open);
    open.className = 'button primary';
    open.addEventListener('click', close);
    return [open, button(copy.openLink.cancel, close, { variant: 'secondary' })];
  });
}

// Someone's wishes, one per block, with their links behind a warning.
export function wishList(wishes, author) {
  return el('ul', { class: 'wishes' },
    wishes.map((wish) => el('li', {}, richText(wish, (url) => confirmLink(url, author)))));
}

// Same as the page shows before the code starts (index.html).
export const loadingScreen = () =>
  el('div', { class: 'loading', role: 'status' }, el('span', { class: 'spinner' }), el('p', {}, copy.loading));

export function infoScreen(texts, ...actions) {
  return [title(texts.title), el('p', {}, texts.body), ...actions];
}

export function offlineScreen(retry) {
  return infoScreen(copy.offline, button(copy.offline.retry, retry));
}
