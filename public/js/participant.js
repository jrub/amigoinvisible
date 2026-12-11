// Participant screens: who are you, budget, wishes, and home.
import { el } from './dom.js';
import { copy } from './copy.js';
import { request, OfflineError } from './api.js';
import { phone } from './phone.js';
import { deriveGroupKeys, encryptText, decryptText } from './crypto.js';
import {
  start, go, title, button, backButton, alertBox, busy, infoScreen, offlineScreen, wishList, modal,
  card, withIcon, emptyState,
} from './ui.js';
import { confetti } from './confetti.js';
import { openOrganizer } from './organizer.js';
import { sameName } from './text.js';

const MAX_WISHES = 5;
const MIN_WISH_FIELDS = 2;
const MAX_WISH_LENGTH = 350;

export async function openGroup(secret, { organize = false } = {}) {
  const group = { secret, ...(await deriveGroupKeys(secret)) };
  if (organize) return openOrganizer(group, { fromLink: true });
  await load(group);
}

function headers(group) {
  const saved = phone.pass(group.id);
  const base = { 'x-proof': group.proof };
  return saved ? { ...base, 'x-person': String(saved.person), 'x-pass': saved.pass } : base;
}

async function decryptWishes(group, payload) {
  if (!payload) return null;
  try {
    return JSON.parse(await decryptText(group.key, payload));
  } catch {
    return 'unreadable';
  }
}

// Fetches the group and shows the right starting screen for this phone.
export async function load(group) {
  let result;
  try {
    result = await request('GET', `/api/groups/${group.id}`, { headers: headers(group) });
  } catch (error) {
    if (error instanceof OfflineError) return start(() => offlineScreen(() => load(group)));
    throw error;
  }
  if (result.status === 404) return start(() => infoScreen(copy.groupGone));
  if (result.status !== 200) return start(() => infoScreen(copy.brokenLink));

  const view = result.body;
  // The organizer unlocked this name: this phone's pass is no longer valid.
  if (view.passRejected) phone.forgetPass(group.id);
  if (!view.me) return start(() => whoAreYou(group, view));
  if (!view.me.answer) return start(() => budgetStep(group, view));

  view.me.ownWishes = await decryptWishes(group, view.me.answer.wishes);
  view.me.gifteeWishes = await decryptWishes(group, view.me.giftee.wishes);
  return start(() => home(group, view));
}

const organizeButton = (group, options) =>
  button(copy.home.organize, () => openOrganizer(group), { variant: 'secondary', ...options });

function whoAreYou(group, view) {
  const names = view.people.map(({ name, joined }, person) => {
    const label = joined
      ? [name, el('span', { class: 'note' }, ` (${copy.whoAreYou.taken})`)]
      : name;
    const node = el('button', { type: 'button', class: `button choice${joined ? ' taken' : ''}` }, label);
    node.addEventListener('click', () => go(joined
      ? () => takenScreen(group, view, name)
      : () => confirmName(group, view, person)));
    return node;
  });
  return [
    title(copy.whoAreYou.title),
    withIcon('📱', copy.whoAreYou.ownPhone, { className: 'hint' }),
    el('div', {}, names),
  ];
}

// The organizer can unlock themselves; everyone else asks the organizer.
function takenScreen(group, view, name) {
  const isOrganizer = sameName(name, view.organizer);
  return [
    backButton(),
    title(copy.taken.title(name)),
    el('p', {}, isOrganizer ? copy.taken.bodyOrganizer(name) : copy.taken.body(name, view.organizer)),
    isOrganizer && organizeButton(group),
  ];
}

function confirmName(group, view, person) {
  const name = view.people[person].name;
  const alert = alertBox();
  const yes = button(copy.confirm.yes, () => busy(yes, copy.loading, async () => {
    try {
      const result = await request('POST', `/api/groups/${group.id}/claim`, {
        headers: { 'x-proof': group.proof },
        body: { person },
      });
      if (result.status === 201) {
        phone.savePass(group.id, result.body.person, result.body.pass);
        return load(group);
      }
      if (result.status === 409) return go(() => takenScreen(group, view, name));
      alert.show(copy.error.body);
    } catch {
      alert.show(copy.offline.body);
    }
  }));
  return [
    backButton(),
    title(copy.confirm.title(name)),
    el('p', {}, copy.confirm.body(name)),
    alert.node,
    el('div', {}, yes, button(copy.confirm.no, () => history.back(), { variant: 'secondary' })),
  ];
}

// Whole euros only. What is typed is never changed behind the person's back
// (so "20,50" cannot silently become 2050): it is checked when they continue.
function amountField(id, label, value, onChange) {
  const input = el('input', {
    id, type: 'text', inputmode: 'numeric', maxlength: '5', autocomplete: 'off',
  });
  input.value = value ?? '';
  input.addEventListener('input', () => onChange(input.value));
  return el('div', { class: 'field' }, el('label', { for: id }, label), input);
}

// Same rule as the server (budget.js): the organizer's optional limits.
const withinLimits = ({ min, max }, limits) => !limits
  || ((limits.min === null || min >= limits.min) && (limits.max === null || max <= limits.max));

// The limits are hidden until someone goes beyond them, so tell them kindly.
function limitsModal(budget, limits) {
  const tooHigh = limits.max !== null && budget.max > limits.max;
  const { joke } = copy.budget;
  const titles = tooHigh ? joke.titles.high : joke.titles.low;
  modal(titles[Math.floor(Math.random() * titles.length)],
    el('p', {}, joke.before, ' ', el('em', {}, joke.word), joke.after(tooHigh, limits)),
    (close) => [button(joke.ok, close)]);
}

function budgetStep(group, view) {
  const draft = phone.draft(group.id);
  const alert = alertBox();
  const save = (field) => (value) => phone.saveDraft(group.id, { ...phone.draft(group.id), [field]: value });
  const form = el('form', { novalidate: true },
    amountField('min', copy.budget.min, draft.min, save('min')),
    amountField('max', copy.budget.max, draft.max, save('max')),
    alert.node,
    button(copy.budget.next, null, { type: 'submit' }),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const min = (phone.draft(group.id).min ?? '').trim();
    const max = (phone.draft(group.id).max ?? '').trim();
    if (!min || !max) return alert.show(copy.budget.missing);
    if (!/^\d+$/.test(min) || !/^\d+$/.test(max)) return alert.show(copy.budget.wholeEuros);
    if (Number(min) > Number(max)) return alert.show(copy.budget.inverted);
    const budget = { min: Number(min), max: Number(max) };
    if (!withinLimits(budget, view.me.limits)) return limitsModal(budget, view.me.limits);
    alert.hide();
    go(() => wishesStep(group, view, budget, 2));
  });
  return [el('p', { class: 'step' }, copy.step(1, 2)), title(copy.budget.title), form];
}

// Grows with its text: resizing a box by hand is awkward on a phone.
function autoGrow(area) {
  const grow = () => {
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
  };
  area.addEventListener('input', grow);
  requestAnimationFrame(grow); // once it is on the page, for saved text
}

function wishField(number, value, onChange) {
  const id = `wish-${number}`;
  const area = el('textarea', { id, rows: '2', class: 'auto-grow', maxlength: String(MAX_WISH_LENGTH) });
  area.value = value ?? '';
  area.addEventListener('input', onChange);
  autoGrow(area);
  return el('div', { class: 'field' }, el('label', { for: id }, copy.wishes.label(number)), area);
}

// step: 2 when answering for the first time, null when editing from home.
function wishesStep(group, view, budget, step, existing = []) {
  const draft = phone.draft(group.id);
  const initial = draft.wishes ?? existing;
  const fields = el('div');
  const alert = alertBox();
  const values = () => [...fields.querySelectorAll('textarea')].map((area) => area.value);
  const saveDraft = () => phone.saveDraft(group.id, { ...phone.draft(group.id), wishes: values() });

  const add = button(copy.wishes.add, () => {
    addField('');
    fields.lastElementChild.querySelector('textarea').focus();
  }, { variant: 'secondary' });
  function addField(value) {
    fields.append(wishField(fields.children.length + 1, value, saveDraft));
    add.hidden = fields.children.length >= MAX_WISHES;
  }
  const count = Math.min(MAX_WISHES, Math.max(MIN_WISH_FIELDS, initial.length));
  for (let i = 0; i < count; i++) addField(initial[i]);

  const send = button(copy.wishes.send, null, { type: 'submit' });
  const form = el('form', { novalidate: true }, fields, add, alert.node, send);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const wishes = values().map((wish) => wish.trim()).filter(Boolean);
    if (wishes.length === 0) return alert.show(copy.wishes.missing);
    busy(send, copy.wishes.sending, () => sendAnswer(group, budget, wishes, alert));
  });
  return [
    backButton(),
    step && el('p', { class: 'step' }, copy.step(step, 2)),
    title(copy.wishes.title),
    el('p', { class: 'hint' }, copy.wishes.hint),
    form,
  ];
}

async function sendAnswer(group, budget, wishes, alert) {
  try {
    const result = await request('PUT', `/api/groups/${group.id}/answer`, {
      headers: headers(group),
      body: { ...budget, wishes: await encryptText(group.key, JSON.stringify(wishes)) },
    });
    if (result.status === 204) {
      phone.clearDraft(group.id);
      return load(group);
    }
    if (result.status === 403) {
      phone.forgetPass(group.id);
      return load(group);
    }
    if (result.status === 422 && result.body?.limits) return limitsModal(budget, result.body.limits);
    alert.show(copy.wishes.failed);
  } catch {
    alert.show(copy.wishes.failed);
  }
}

// Whom you give to stands out above everything else; their wishes follow.
function gifteeSections(view) {
  const { giftee, gifteeWishes } = view.me;
  let wishes;
  if (gifteeWishes === null) wishes = card(copy.home.wishesOf(giftee.name), emptyState('⏳', copy.home.noWishes));
  else if (gifteeWishes === 'unreadable') wishes = card(null, el('p', {}, copy.home.unreadable));
  else wishes = card(copy.home.wishesOf(giftee.name), wishList(gifteeWishes, giftee.name));
  wishes.classList.add('appear');
  return [
    el('section', { class: 'card feature appear', tabindex: '-1' },
      el('p', { class: 'label' }, copy.home.givesTo),
      el('p', { class: 'giftee' }, giftee.name)),
    wishes,
  ];
}

// Three states: too few answers (no amounts, the server withholds them, so
// two placeholders hold their place), provisional (burgundy) and final once
// everyone has answered (green). The sentence below says how many answered.
function rangeSection({ range }) {
  const { answered, total } = range;
  if (range.min === undefined) {
    const [from, to, euros] = copy.home.unknown;
    return card(copy.home.range,
      el('p', { class: 'range unknown', 'aria-hidden': 'true' },
        from, el('span', { class: 'slot' }, '?'), to, el('span', { class: 'slot' }, '?'), euros),
      el('p', {}, copy.home.tooFew(answered, total)));
  }
  const final = answered === total;
  return card(copy.home.range,
    el('p', { class: final ? 'range' : 'range provisional' }, copy.home.rangeValue(range.min, range.max)),
    el('p', {}, final ? copy.home.complete : copy.home.partial(answered, total)));
}

// What you asked for, with a small way to change it: seeing them helps, and
// changing them is not the main thing to do here.
function ownWishesSection(group, view) {
  const { me } = view;
  const wishes = Array.isArray(me.ownWishes) ? me.ownWishes : [];
  const edit = button(copy.home.edit, () => go(() => wishesStep(
    group, view, { min: me.answer.min, max: me.answer.max }, null, wishes,
  )), { variant: 'secondary small' });
  edit.setAttribute('aria-label', copy.home.editLabel);
  return card(copy.home.ownWishes,
    wishes.length ? wishList(wishes, me.name) : el('p', {}, copy.home.unreadable),
    edit);
}

// Whom you give to comes first, in the green card, with a button that nudges
// until it is tapped. Later visits ask "¿Recuerdas…?" (confetti included).
// Organizar sits in the top corner, for the organizer only.
function home(group, view) {
  const { me } = view;
  const seen = phone.revealed(group.id, me.person);
  const reveal = el('section', { class: 'card feature' },
    el('p', { class: 'big-icon', 'aria-hidden': 'true' }, '🎁'),
    button(seen ? copy.home.revealAgain : copy.home.reveal, () => {
      phone.saveRevealed(group.id, me.person);
      const sections = gifteeSections(view);
      reveal.replaceWith(...sections);
      sections[0].focus();
      confetti();
    }, { variant: 'primary nudge' }));
  return [
    sameName(me.name, view.organizer)
      && el('div', { class: 'top-action' }, organizeButton(group, { variant: 'secondary small' })),
    title(copy.home.greeting(me.name)),
    reveal,
    rangeSection(me),
    ownWishesSection(group, view),
  ];
}
