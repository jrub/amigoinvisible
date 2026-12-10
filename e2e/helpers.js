// Helpers to simulate a family: create groups and give each person a phone.
import { expect } from '@playwright/test';
import { newSecret, deriveGroupKeys } from '../public/js/crypto.js';

export const SITE_KEY = process.env.CREATE_KEY ?? 'local-test-key';

// Creates a group straight through the API (the UI is tested separately).
export async function createGroup(request, { people, couples = [], organizer = people[0], limits }) {
  const secret = newSecret();
  const { id, proof } = await deriveGroupKeys(secret);
  const response = await request.post('/api/groups', {
    headers: { 'x-site-key': SITE_KEY },
    data: { id, proof, name: 'Familia de prueba', organizer, people, couples, limits },
  });
  expect(response.status()).toBe(201);
  return secret;
}

// A new phone: its own storage, same device profile as the test project.
export async function newPhone(browser, testInfo) {
  const context = await browser.newContext(testInfo.project.use);
  const page = await context.newPage();
  page.on('dialog', (dialog) => dialog.accept());
  return page;
}

// Opens the group link fresh, like tapping it in a chat.
export async function openLink(page, secret) {
  await page.goto('about:blank');
  await page.goto(`/#${secret}`);
}

// The organizer's own link, as kept from the "Grupo creado" screen.
export async function openOrganizerLink(page, secret) {
  await page.goto('about:blank');
  await page.goto(`/#${secret}/organizar`);
  await enterSiteKey(page);
}

export async function claim(page, secret, name) {
  await openLink(page, secret);
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name: `¿Eres ${name}?` })).toBeVisible();
  await page.getByRole('button', { name: 'Sí' }).click();
}

export async function answer(page, { min = '20', max = '40', wishes = ['Un libro'] } = {}) {
  await page.getByLabel('Mínimo (€)').fill(min);
  await page.getByLabel('Máximo (€)').fill(max);
  await page.getByRole('button', { name: 'Siguiente' }).click();
  for (const [index, wish] of wishes.entries()) {
    if (index >= 2) await page.getByRole('button', { name: 'Añadir otro deseo' }).click();
    await page.getByLabel(`Deseo ${index + 1}`).fill(wish);
  }
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByRole('button', { name: 'Ver a quién le regalas' })).toBeVisible();
}

export async function enterSiteKey(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Clave').fill(SITE_KEY);
  await dialog.getByRole('button', { name: 'Entrar' }).click();
  await expect(dialog).toBeHidden();
}

export async function giftee(page) {
  await page.getByRole('button', { name: 'Ver a quién le regalas' }).click();
  return (await page.locator('.giftee').textContent()).trim();
}
