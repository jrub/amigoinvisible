// Organizer screens: site key, create a group, review, share, organize.
import { el } from './dom.js';
import { copy } from './copy.js';
import { request } from './api.js';
import { phone } from './phone.js';
import { newSecret, deriveGroupKeys, decryptText } from './crypto.js';
import { copyText, whatsappButton } from './share.js';
import { sameName } from './text.js';
import {
  start, go, refresh, title, button, backButton, alertBox, busy, offlineScreen, wishList, card, modal, dots, tags,
} from './ui.js';
import { confetti } from './confetti.js';

// Asks for the site key in a modal dialog over the current screen, checks it
// with the server, and keeps it while the tab is open.
function askSiteKey({ onSuccess, onCancel }) {
  const alert = alertBox();
  const input = el('input', { id: 'site-key', type: 'password', autocomplete: 'current-password', required: true });
  const enter = button(copy.siteKey.enter, null, { type: 'submit' });
  const form = el('form', { novalidate: true },
    el('h2', {}, copy.siteKey.title),
    el('p', {}, copy.siteKey.body),
    el('div', { class: 'field' }, el('label', { for: 'site-key' }, copy.siteKey.label), input),
    alert.node,
    el('div', {}, enter, button(copy.siteKey.cancel, () => close(onCancel), { variant: 'secondary' })),
  );
  const dialog = el('dialog', { 'aria-labelledby': 'site-key-title' }, form);
  form.firstElementChild.id = 'site-key-title';

  function close(then) {
    dialog.close();
    dialog.remove();
    then?.();
  }
  // Escape must not leave a form that cannot work without the key.
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    busy(enter, copy.loading, async () => {
      try {
        const result = await request('POST', '/api/site-key', { headers: { 'x-site-key': input.value } });
        if (result.status !== 204) return alert.show(copy.siteKey.wrong);
        phone.saveSiteKey(input.value);
        close(onSuccess);
      } catch {
        alert.show(copy.offline.body);
      }
    });
  });
  document.body.append(dialog);
  dialog.showModal();
  input.focus();
}

function withSiteKey(action, onCancel) {
  if (phone.siteKey()) return action();
  askSiteKey({ onSuccess: action, onCancel });
}

// ---- Create ---------------------------------------------------------------

export function openCreate() {
  const state = {
    groupName: '', yourName: '', takePart: true, peopleText: '', couples: [], limitMin: '', limitMax: '',
  };
  start(() => createForm(state));
  withSiteKey(() => {}, () => { location.hash = ''; });
}

// Same limits as the server (handler.js).
const MAX_NAME = 25;
const MAX_PEOPLE = 30;

// Everyone taking part: the organizer first (if they take part), then the
// list. skipLine leaves out the line being typed (see liveError).
function participants(state, skipLine = -1) {
  const listed = state.peopleText.split('\n')
    .filter((_, index) => index !== skipLine)
    .map((line) => line.trim()).filter(Boolean);
  const yourName = state.yourName.trim();
  const organizerListed = listed.some((name) => sameName(name, yourName));
  return state.takePart && yourName && !organizerListed ? [yourName, ...listed] : listed;
}

const findDuplicate = (people) =>
  people.find((name, i) => people.findIndex((other) => sameName(name, other)) !== i);

// Problems with the list worth telling while typing, not only on "Revisar".
// The line with the cursor is still being written ("Ana" on the way to
// "Ana M."), so it does not count as a duplicate yet.
function liveError(state, caretLine) {
  const people = participants(state);
  const tooLong = people.find((name) => name.length > MAX_NAME);
  if (tooLong) return copy.create.errors.tooLong(tooLong);
  if (people.length > MAX_PEOPLE) return copy.create.errors.tooMany;
  const duplicate = findDuplicate(participants(state, caretLine));
  return duplicate ? copy.create.errors.duplicate(duplicate) : null;
}

// A price limit as typed: empty is no limit (null), otherwise whole euros.
// Anything else is undefined, so validation can point at it.
function parseLimit(text) {
  const value = text.trim();
  if (!value) return null;
  return /^\d+$/.test(value) ? Number(value) : undefined;
}

const limits = (state) => ({ min: parseLimit(state.limitMin), max: parseLimit(state.limitMax) });

function validate(state) {
  const people = participants(state);
  const groupName = state.groupName.trim();
  const yourName = state.yourName.trim();
  if (!groupName || groupName.length > 40) return copy.create.errors.groupName;
  if (!yourName || yourName.length > MAX_NAME) return copy.create.errors.yourName;
  const tooLong = people.find((name) => name.length > MAX_NAME);
  if (tooLong) return copy.create.errors.tooLong(tooLong);
  if (people.length < 3) return copy.create.errors.tooFew;
  if (people.length > MAX_PEOPLE) return copy.create.errors.tooMany;
  const duplicate = findDuplicate(people);
  if (duplicate) return copy.create.errors.duplicate(duplicate);
  const { min, max } = limits(state);
  if (min === undefined || max === undefined || (min !== null && max !== null && min > max)) {
    return copy.create.errors.limits;
  }
  return null;
}

function textField(id, label, value, onInput, {
  hint, placeholder, multiline = false, maxlength, inputmode,
} = {}) {
  const input = multiline
    ? el('textarea', { id, rows: '6', placeholder, 'aria-describedby': hint ? `${id}-hint` : null })
    : el('input', {
      id, type: 'text', maxlength, inputmode, autocomplete: 'off', 'aria-describedby': hint ? `${id}-hint` : null,
    });
  input.value = value;
  input.addEventListener('input', () => onInput(input.value, input));
  return el('div', { class: 'field' },
    el('label', { for: id }, label),
    hint && el('p', { class: 'hint', id: `${id}-hint` }, hint),
    input);
}

// Couples: tap one name, then another, and they become a pair.
// A person can be in several pairs (any two people who must not give to
// each other). Pairs are shown as tags with a remove button.
function couplesEditor(state) {
  const container = el('div');
  let selected = null;

  function pick(name) {
    if (selected === null) selected = name;
    else if (selected === name) selected = null;
    else {
      const exists = state.couples.some((pair) => pair.includes(selected) && pair.includes(name));
      if (!exists) state.couples.push([selected, name]);
      selected = null;
    }
    render();
    // Keep the keyboard where it was after re-rendering.
    [...container.querySelectorAll('.chip')].find((chip) => chip.textContent === name)?.focus();
  }

  function render() {
    const people = participants(state);
    // Drop pairs and selections of people no longer in the list.
    state.couples = state.couples.filter(([a, b]) => people.includes(a) && people.includes(b));
    if (!people.includes(selected)) selected = null;

    const chips = people.map((name) => {
      const chip = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(name === selected) }, name);
      chip.addEventListener('click', () => pick(name));
      return chip;
    });
    const pairs = state.couples.map((pair, index) => {
      const remove = el('button', { type: 'button', 'aria-label': copy.create.removePair(...pair) }, '×');
      remove.addEventListener('click', () => { state.couples.splice(index, 1); render(); });
      return el('li', {}, pair.join(' – '), remove);
    });
    container.replaceChildren(
      people.length ? el('div', { class: 'chips' }, chips) : el('p', { class: 'hint' }, copy.create.peopleFirst),
      el('p', { class: 'hint', role: 'status' }, selected ? copy.create.pickPartner(selected) : ''),
      el('ul', { class: 'pairs' }, pairs),
    );
  }

  render();
  return { node: container, render };
}

function createForm(state) {
  const alert = alertBox();
  const listAlert = alertBox();
  const couples = couplesEditor(state);
  const checkList = (caretLine = -1) => {
    const error = liveError(state, caretLine);
    if (error) listAlert.show(error);
    else listAlert.hide();
  };
  const caretLine = (input) => input.value.slice(0, input.selectionStart).split('\n').length - 1;
  const takePart = el('input', { id: 'take-part', type: 'checkbox' });
  takePart.checked = state.takePart;
  takePart.addEventListener('change', () => { state.takePart = takePart.checked; couples.render(); });

  const form = el('form', { novalidate: true },
    textField('group-name', copy.create.groupName, state.groupName,
      (value) => { state.groupName = value; }, { hint: copy.create.groupNameHint, maxlength: '40' }),
    textField('your-name', copy.create.yourName, state.yourName,
      (value) => { state.yourName = value; couples.render(); checkList(); }, { maxlength: String(MAX_NAME) }),
    el('div', { class: 'field checkbox' }, takePart, el('label', { for: 'take-part' }, copy.create.takePart)),
    textField('people', copy.create.people, state.peopleText,
      (value, input) => { state.peopleText = value; couples.render(); checkList(caretLine(input)); },
      { placeholder: copy.create.peopleHint, multiline: true }),
    listAlert.node,
    el('fieldset', {},
      el('legend', {}, copy.create.couples),
      el('p', { class: 'hint' }, copy.create.couplesHint),
      couples.node),
    el('fieldset', {},
      el('legend', {}, copy.create.limits),
      el('p', { class: 'hint' }, copy.create.limitsHint),
      textField('limit-min', copy.budget.min, state.limitMin,
        (value) => { state.limitMin = value; }, { maxlength: '5', inputmode: 'numeric' }),
      textField('limit-max', copy.budget.max, state.limitMax,
        (value) => { state.limitMax = value; }, { maxlength: '5', inputmode: 'numeric' })),
    alert.node,
    button(copy.create.review, null, { type: 'submit' }),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const error = validate(state);
    if (error) return alert.show(error);
    go(() => reviewScreen(state));
  });
  return [title(copy.create.title), form];
}

function reviewScreen(state) {
  const people = participants(state);
  const alert = alertBox();
  const create = button(copy.review.create, () => busy(create, copy.review.creating, () => createGroup(state, alert)));
  return [
    backButton(),
    title(copy.review.title),
    el('dl', { class: 'summary' },
      el('dt', {}, copy.create.groupName), el('dd', {}, state.groupName.trim()),
      el('dt', {}, copy.review.organizer), el('dd', {}, state.yourName.trim()),
      el('dt', {}, copy.review.people(people.length)), el('dd', {}, copy.review.names(people)),
      el('dt', {}, copy.create.couples),
      el('dd', {}, state.couples.length
        ? el('ul', { class: 'pairs fixed' }, state.couples.map((pair) => el('li', {}, pair.join(' – '))))
        : copy.review.noCouples),
      el('dt', {}, copy.create.limits), el('dd', {}, copy.review.limitsValue(limits(state)))),
    alert.node,
    el('div', {}, create, button(copy.review.fix, () => history.back(), { variant: 'secondary' })),
  ];
}

async function createGroup(state, alert) {
  const secret = newSecret();
  const { id, proof } = await deriveGroupKeys(secret);
  try {
    const result = await request('POST', '/api/groups', {
      headers: { 'x-site-key': phone.siteKey() ?? '' },
      body: {
        id,
        proof,
        name: state.groupName.trim(),
        organizer: state.yourName.trim(),
        people: participants(state),
        couples: state.couples,
        limits: limits(state),
      },
    });
    if (result.status === 201) {
      start(() => createdScreen(state, secret));
      return confetti();
    }
    if (result.status === 422) return alert.show(copy.review.impossible(result.body.stuck, result.body.options));
    if (result.status === 403) {
      phone.forgetSiteKey();
      return withSiteKey(() => createGroup(state, alert));
    }
    alert.show(copy.review.failed);
  } catch {
    alert.show(copy.review.failed);
  }
}

// A link shown in full, wrapped, so the organizer sees exactly what they
// share, with a button to copy it.
function linkWithCopy(id, link, label, variant = 'primary') {
  const box = el('p', { id, class: 'link-box' }, link);
  const status = el('p', { role: 'status' });
  const copyButton = button(label, async () => {
    if (await copyText(link)) {
      status.textContent = copy.created.copied;
    } else {
      window.getSelection().selectAllChildren(box);
      status.textContent = copy.created.copyByHand;
    }
  }, { variant });
  return { box, status, copyButton };
}

function createdScreen(state, secret) {
  const group = linkWithCopy('group-link', `${location.origin}/#${secret}`, copy.created.copy);
  const organize = linkWithCopy('organize-link', `${location.origin}/#${secret}/${ORGANIZE}`,
    copy.created.copyOrganize, 'secondary');
  const message = copy.created.message(state.yourName.trim(), state.groupName.trim(), group.box.textContent);
  return [
    title(copy.created.title),
    el('p', {}, copy.created.body),
    group.box,
    group.status,
    el('div', {},
      group.copyButton,
      whatsappButton(copy.created.whatsapp, message)),
    card(copy.created.organizeTitle,
      el('p', {}, copy.created.organizeBody),
      organize.box,
      organize.status,
      organize.copyButton),
    state.takePart && button(copy.created.goToGroup, () => { location.hash = secret; }, { variant: 'secondary' }),
  ];
}

// ---- Organize -------------------------------------------------------------

// The organizer's own link: the group link followed by "/organizar".
export const ORGANIZE = 'organizar';

// From a screen of the group (a new step) or straight from the organizer's
// link (the first screen). Cancelling the key from the link opens the group.
export function openOrganizer(group, { fromLink = false } = {}) {
  if (!fromLink) return withSiteKey(() => loadOrganizer(group, go));
  withSiteKey(() => loadOrganizer(group, start), () => { location.hash = group.secret; });
}

async function loadOrganizer(group, show) {
  let result;
  try {
    result = await request('GET', `/api/groups/${group.id}/organizer`, {
      headers: { 'x-proof': group.proof, 'x-site-key': phone.siteKey() ?? '' },
    });
  } catch {
    return show(() => offlineScreen(() => loadOrganizer(group, refresh)));
  }
  if (result.status === 403) {
    phone.forgetSiteKey();
    return withSiteKey(() => loadOrganizer(group, show));
  }
  const people = await Promise.all(result.body.people.map(async (person) => ({
    ...person,
    wishes: person.wishes ? await decryptOrNull(group, person.wishes) : null,
  })));
  show(() => organizeScreen(group, people));
}

async function decryptOrNull(group, payload) {
  try {
    return JSON.parse(await decryptText(group.key, payload));
  } catch {
    return null;
  }
}

// Asks in the app's own dialog, then unlocks and reloads the list.
function confirmUnlock(group, person, index) {
  const { organize } = copy;
  modal(organize.unlockTitle(person.name), el('p', {}, organize.unlockBody), (close) => {
    const yes = button(organize.unlockYes, () => busy(yes, copy.loading, async () => {
      await request('POST', `/api/groups/${group.id}/unlock`, {
        headers: { 'x-proof': group.proof, 'x-site-key': phone.siteKey() ?? '' },
        body: { person: index },
      }).catch(() => null);
      close();
      loadOrganizer(group, refresh);
    }));
    return [yes, button(organize.unlockNo, close, { variant: 'secondary' })];
  });
}

// Each person's state as a tag: green done, burgundy half-way, grey not yet.
function statusTag(person) {
  if (person.answered) return { text: copy.organize.answered, variant: 'done' };
  if (person.joined) return { text: copy.organize.joined };
  return { text: copy.organize.notJoined, variant: 'quiet' };
}

function personCard(group, person, index) {
  return card(person.name,
    tags([statusTag(person)]),
    person.wishes && wishList(person.wishes, person.name),
    person.joined && button(copy.organize.unlock(person.name),
      () => confirmUnlock(group, person, index), { variant: 'secondary' }));
}

function progressSection(people) {
  const answered = people.filter((person) => person.answered).length;
  const missing = people.filter((person) => !person.answered);
  return card(null,
    el('p', {}, missing.length ? copy.organize.progress(answered, people.length) : copy.organize.allAnswered),
    dots(answered, people.length),
    missing.length > 0 && el('p', { class: 'label' }, copy.organize.missing),
    missing.length > 0 && tags(missing.map((person) => ({ text: person.name }))));
}

function organizeScreen(group, people) {
  return [
    history.state?.depth > 0 && backButton(),
    title(copy.organize.title),
    progressSection(people),
    people.map((person, index) => personCard(group, person, index)),
  ];
}
