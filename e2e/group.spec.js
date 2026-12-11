import { test, expect } from '@playwright/test';
import {
  SITE_KEY, createGroup, newPhone, openLink, openOrganizerLink, claim, answer, giftee, enterSiteKey,
} from './helpers.js';

const FAMILY = ['Carmen', 'Pepe', 'Ana', 'Luis', 'Marta'];

// Tapping two names in the couples box pairs them.
async function pair(page, a, b) {
  const couples = page.getByRole('group', { name: 'Parejas que no se regalan entre sí' });
  await couples.getByRole('button', { name: a, exact: true }).click();
  await expect(couples.getByRole('status')).toHaveText(`Ahora toca a la pareja de ${a}.`);
  await couples.getByRole('button', { name: b, exact: true }).click();
}

test('the organizer creates a group and gets the link to share', async ({ page }) => {
  await page.goto('/#crear');
  const dialog = page.getByRole('dialog');
  const key = dialog.getByLabel('Clave', { exact: true });
  await key.fill('wrong');
  await expect(key).toHaveAttribute('type', 'password');
  await dialog.getByRole('button', { name: 'Mostrar lo escrito' }).click();
  await expect(key).toHaveAttribute('type', 'text');
  await dialog.getByRole('button', { name: 'Ocultar lo escrito' }).click();
  await expect(key).toHaveAttribute('type', 'password');
  await dialog.getByRole('button', { name: 'Entrar' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('La clave no es correcta.');
  await key.fill(SITE_KEY);
  await dialog.getByRole('button', { name: 'Entrar' }).click();
  await expect(dialog).toBeHidden();

  await page.getByLabel('Nombre del grupo').fill('Familia 2026');
  await page.getByLabel('Tu nombre').fill('Carmen');
  await page.getByLabel('Participantes').fill('Pepe\nMaría José\nLuis');
  await pair(page, 'Carmen', 'Pepe');
  await expect(page.getByRole('button', { name: 'Quitar la pareja Carmen y Pepe' })).toBeVisible();
  await page.getByRole('group', { name: 'Límites de precio' }).getByLabel('Máximo (€)').fill('100');
  await page.getByRole('button', { name: 'Revisar' }).click();

  await expect(page.getByText('María José')).toBeVisible();
  await expect(page.getByText('Carmen – Pepe')).toBeVisible();
  await expect(page.getByText('Hasta 100 €')).toBeVisible();
  await page.getByRole('button', { name: 'Crear el grupo' }).click();
  await expect(page.getByRole('heading', { name: 'Grupo creado' })).toBeVisible();
  const link = await page.locator('#group-link').textContent();
  expect(link).toMatch(/\/#[A-Za-z0-9_-]{22}$/);
  await expect(page.locator('#organize-link')).toHaveText(`${link}/organizar`);
  const message = `Carmen os invita al amigo invisible «Familia 2026» 🎁 ¡Entra y participa!\n${link}`;
  await expect(page.getByRole('link', { name: 'Enviar por WhatsApp' }))
    .toHaveAttribute('href', `whatsapp://send?text=${encodeURIComponent(message)}`);

  await page.getByRole('button', { name: 'Ir al grupo' }).click();
  await expect(page.getByRole('heading', { name: '¿Quién eres?' })).toBeVisible();
});

test('the participant list is checked while typing', async ({ page }) => {
  await page.goto('/#crear');
  await enterSiteKey(page);
  await page.getByLabel('Tu nombre').fill('Carmen');
  const list = page.getByLabel('Participantes');
  await list.fill('Pepe\nMaría de la Concepción Gómez');
  await expect(page.getByRole('alert')).toHaveText('«María de la Concep…» es demasiado largo: como mucho 25 letras.');
  await list.fill('Pepe\nMaría de la Concepción\nPepe\nLuis');
  await expect(page.getByRole('alert')).toHaveText('Pepe está repetido. Si hay dos personas con el mismo nombre, añade una inicial.');
  await list.fill('Pepe\nMaría de la Concepción\nLuis');
  await expect(page.getByRole('alert')).toBeHidden();
});

test('an impossible draw names the people left without options', async ({ page }) => {
  await page.goto('/#crear');
  await enterSiteKey(page);
  await page.getByLabel('Nombre del grupo').fill('Imposible');
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Participantes').fill('Luis\nPepe');
  await pair(page, 'Ana', 'Luis');
  await pair(page, 'Ana', 'Pepe');
  await page.getByRole('button', { name: 'Revisar' }).click();
  await page.getByRole('button', { name: 'Crear el grupo' }).click();
  await expect(page.getByRole('alert')).toContainText('Ana no puede regalar a nadie');
});

test('the whole family answers: everyone gives once, nobody to themselves, the couple is respected',
  async ({ browser, request }, testInfo) => {
    const secret = await createGroup(request, { people: FAMILY, couples: [['Carmen', 'Pepe']] });
    const phones = {};
    for (const name of FAMILY) {
      phones[name] = await newPhone(browser, testInfo);
      await claim(phones[name], secret, name);
      await answer(phones[name], { wishes: [`Regalo para ${name}`] });
      if (name === FAMILY[2]) {
        await expect(phones[name].getByText(/^Provisional: van 3 de 5 respuestas\./)).toBeVisible();
      }
    }
    // Everyone has answered: each one now sees their giftee and their wishes.
    const pairs = {};
    for (const name of FAMILY) {
      await phones[name].reload();
      pairs[name] = await giftee(phones[name]);
      await expect(phones[name].getByText(`Regalo para ${pairs[name]}`)).toBeVisible();
      await expect(phones[name].getByText(/^Ya han contestado todos\./)).toBeVisible();
    }
    expect(Object.values(pairs).sort()).toEqual([...FAMILY].sort());
    for (const [giver, receiver] of Object.entries(pairs)) expect(receiver).not.toBe(giver);
    expect(pairs.Carmen).not.toBe('Pepe');
    expect(pairs.Pepe).not.toBe('Carmen');
  });

test('the range is hidden until you enter your own budget, then shows its basis',
  async ({ browser, request }, testInfo) => {
    const secret = await createGroup(request, { people: FAMILY });
    const first = await newPhone(browser, testInfo);
    await claim(first, secret, 'Ana');
    await answer(first, { min: '10', max: '30' });
    await expect(first.getByText('Se verá cuando hayan contestado al menos 3 personas. Van 1 de 5.')).toBeVisible();
    await expect(first.getByText(/\d €$/)).toHaveCount(0);

    const second = await newPhone(browser, testInfo);
    await claim(second, secret, 'Luis');
    await expect(second.getByRole('heading', { name: /rango de dinero/ })).toBeVisible();
    await expect(second.getByText('Precio orientativo')).toHaveCount(0);
    await expect(second.getByText(/€$/)).toHaveCount(0);
  });

test('after the first time, the button asks whether you remember', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: FAMILY });
  const phone = await newPhone(browser, testInfo);
  await claim(phone, secret, 'Ana');
  await answer(phone);
  const name = await giftee(phone);
  await expect(phone.getByText('Todavía no lo ha dicho. Cuando lo diga, aparecerá aquí.', { exact: false })).toBeVisible();
  await phone.reload();
  await phone.getByRole('button', { name: '¿Recuerdas a quién le regalas? 🤫' }).click();
  await expect(phone.locator('.giftee')).toHaveText(name);
});

test('five wishes at most', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: FAMILY });
  const phone = await newPhone(browser, testInfo);
  await claim(phone, secret, 'Ana');
  await phone.getByLabel('Mínimo (€)').fill('20');
  await phone.getByLabel('Máximo (€)').fill('40');
  await phone.getByRole('button', { name: 'Siguiente' }).click();
  const add = phone.getByRole('button', { name: 'Añadir otro deseo' });
  for (let i = 0; i < 3; i++) await add.click();
  await expect(phone.getByLabel('Deseo 5')).toBeVisible();
  await expect(add).toBeHidden();
});

test('budgets accept whole euros only', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: FAMILY });
  const phone = await newPhone(browser, testInfo);
  await claim(phone, secret, 'Ana');
  await phone.getByLabel('Mínimo (€)').fill('20,5');
  await phone.getByLabel('Máximo (€)').fill('40');
  await phone.getByRole('button', { name: 'Siguiente' }).click();
  await expect(phone.getByRole('alert')).toHaveText('Solo números enteros, sin céntimos.');
  await expect(phone.getByLabel('Mínimo (€)')).toHaveValue('20,5');
});

test('going beyond the hidden price limits gets a friendly explanation', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: FAMILY, limits: { min: 5, max: 100 } });
  const phone = await newPhone(browser, testInfo);
  await claim(phone, secret, 'Pepe');
  await expect(phone.getByText(/límite/)).toHaveCount(0);
  await phone.getByLabel('Mínimo (€)').fill('20');
  await phone.getByLabel('Máximo (€)').fill('1000');
  await phone.getByRole('button', { name: 'Siguiente' }).click();
  const dialog = phone.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName(/hipoteca|venido arriba|lotería/);
  await expect(dialog).toContainText('El rango final será la mediana, por lo que un valor tan alto desfasaría mucho. La persona organizadora ha puesto unos límites de 5 a 100 €.');
  await expect(dialog.locator('em')).toHaveText('mediana');
  await dialog.getByRole('button', { name: 'Vale, lo cambio' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(phone.getByLabel('Máximo (€)')).toHaveValue('1000');
  await phone.getByLabel('Máximo (€)').fill('50');
  await phone.getByRole('button', { name: 'Siguiente' }).click();
  await expect(phone.getByLabel('Deseo 1')).toBeVisible();
});

test('a wish box grows as you write', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: FAMILY });
  const phone = await newPhone(browser, testInfo);
  await claim(phone, secret, 'Ana');
  await phone.getByLabel('Mínimo (€)').fill('20');
  await phone.getByLabel('Máximo (€)').fill('40');
  await phone.getByRole('button', { name: 'Siguiente' }).click();
  const wish = phone.getByLabel('Deseo 1');
  const before = (await wish.boundingBox()).height;
  await wish.fill('Un libro de cocina mediterránea con muchas fotos y recetas fáciles '.repeat(5));
  expect((await wish.boundingBox()).height).toBeGreaterThan(before * 2);
});

test('"No" on "¿Eres…?" goes back to the names', async ({ page, request }) => {
  const secret = await createGroup(request, { people: FAMILY });
  await openLink(page, secret);
  await page.getByRole('button', { name: 'Ana', exact: true }).click();
  await page.getByRole('button', { name: 'No' }).click();
  await expect(page.getByRole('heading', { name: '¿Quién eres?' })).toBeVisible();
});

test('the same phone is recognized; another phone finds the name taken until the organizer unlocks it',
  async ({ browser, request }, testInfo) => {
    const secret = await createGroup(request, { people: FAMILY, organizer: 'Carmen' });
    const ana = await newPhone(browser, testInfo);
    await claim(ana, secret, 'Ana');
    await answer(ana);
    await ana.reload();
    await expect(ana.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible();

    const newAnaPhone = await newPhone(browser, testInfo);
    await openLink(newAnaPhone, secret);
    await newAnaPhone.getByRole('button', { name: /^Ana/ }).click();
    await expect(newAnaPhone.getByRole('heading', { name: 'Ana ya ha entrado desde otro móvil' })).toBeVisible();
    await expect(newAnaPhone.getByText('pide a Carmen que te desbloquee')).toBeVisible();

    const organizer = await newPhone(browser, testInfo);
    await openOrganizerLink(organizer, secret);
    await organizer.getByRole('button', { name: 'Desbloquear a Ana' }).click();
    const dialog = organizer.getByRole('dialog', { name: '¿Desbloquear a Ana?' });
    await expect(dialog).toContainText('Tendrá que volver a tocar su nombre.');
    await dialog.getByRole('button', { name: 'Desbloquear' }).click();
    await expect(organizer.getByRole('button', { name: 'Desbloquear a Ana' })).toHaveCount(0);

    await claim(newAnaPhone, secret, 'Ana');
    await expect(newAnaPhone.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible();
    await ana.reload();
    await expect(ana.getByRole('heading', { name: '¿Quién eres?' })).toBeVisible();
  });

test('the organizer sees who is missing and every wish, but never who gives to whom',
  async ({ browser, request }, testInfo) => {
    const secret = await createGroup(request, { people: FAMILY });
    const ana = await newPhone(browser, testInfo);
    await claim(ana, secret, 'Ana');
    await answer(ana, { wishes: ['Una bufanda azul'] });

    const organizer = await newPhone(browser, testInfo);
    await openOrganizerLink(organizer, secret);
    await expect(organizer.getByText('Han respondido 1 de 5.')).toBeVisible();
    await expect(organizer.locator('.tags').first().getByRole('listitem'))
      .toHaveText(['Carmen', 'Pepe', 'Luis', 'Marta']);
    await expect(organizer.getByText('Una bufanda azul')).toBeVisible();
    await expect(organizer.getByText(/regalas/i)).toHaveCount(0);
  });

test('only the organizer sees the way into Organizar', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: FAMILY, organizer: 'Carmen' });
  const ana = await newPhone(browser, testInfo);
  await openLink(ana, secret);
  await expect(ana.getByRole('button', { name: 'Organizar' })).toHaveCount(0);
  await claim(ana, secret, 'Ana');
  await answer(ana);
  await expect(ana.getByRole('button', { name: 'Organizar' })).toHaveCount(0);

  const carmen = await newPhone(browser, testInfo);
  await claim(carmen, secret, 'Carmen');
  await answer(carmen);
  await expect(carmen.getByRole('button', { name: 'Cambiar mis deseos' })).toBeVisible();
  await carmen.getByRole('button', { name: 'Organizar' }).click();
  await enterSiteKey(carmen);
  await expect(carmen.getByRole('heading', { name: 'Organizar' })).toBeVisible();
});

test('wishes never travel readable over the network', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: FAMILY });
  const phone = await newPhone(browser, testInfo);
  const bodies = [];
  phone.on('request', (sent) => bodies.push(sent.postData() ?? ''));
  phone.on('response', async (received) => {
    if (received.url().includes('/api/')) bodies.push(await received.text().catch(() => ''));
  });
  await claim(phone, secret, 'Ana');
  await answer(phone, { wishes: ['Pendientes de plata secretos'] });
  await phone.reload();
  await expect(phone.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible();
  expect(bodies.join('\n')).not.toContain('Pendientes de plata');
});

test('an attack inside a wish shows as text and never runs', async ({ browser, request }, testInfo) => {
  const secret = await createGroup(request, { people: ['Ana', 'Luis', 'Pepe'] });
  const attack = '<img src=x onerror="window.hacked=1"> javascript:window.hacked=1 <script>window.hacked=1</script>';
  const phones = {};
  for (const name of ['Ana', 'Luis', 'Pepe']) {
    phones[name] = await newPhone(browser, testInfo);
    await claim(phones[name], secret, name);
    await answer(phones[name], { wishes: [attack, 'https://example.com/regalo'] });
  }
  const page = phones.Ana;
  await page.reload(); // the others answered after Ana
  await giftee(page);
  const wishes = page.locator('.wishes').first(); // the giftee's; yours come after
  await expect(wishes.locator('li').first()).toHaveText(attack);
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
  await expect(page.locator('.wishes img')).toHaveCount(0);
  const links = wishes.locator('a');
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAttribute('href', 'https://example.com/regalo');
  await expect(links).toHaveAttribute('rel', 'noopener noreferrer nofollow');
});

test('a link in a wish asks first, naming the site and who wrote it', async ({ browser, request }, testInfo) => {
  const people = ['Ana', 'Luis', 'Pepe'];
  const secret = await createGroup(request, { people });
  const phones = {};
  for (const name of people) {
    phones[name] = await newPhone(browser, testInfo);
    await claim(phones[name], secret, name);
    await answer(phones[name], { wishes: ['Este: https://www.example.com/regalo'] });
  }
  const page = phones.Ana;
  await page.reload();
  const author = await giftee(page);
  await page.locator('.wishes a').first().click();
  const dialog = page.getByRole('dialog', { name: '¿Abrir este enlace?' });
  await expect(dialog).toContainText('Lleva a example.com.');
  await expect(dialog).toContainText(`Lo ha escrito ${author}.`);
  const open = dialog.getByRole('link', { name: 'Abrir' });
  await expect(open).toHaveAttribute('href', 'https://www.example.com/regalo');
  await expect(open).toHaveAttribute('rel', 'noopener noreferrer nofollow');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toHaveCount(0);
  expect(page.context().pages()).toHaveLength(1);
  // "Abrir" really opens it, in a new tab (answered locally, no real network).
  await page.context().route('https://www.example.com/**', (route) => route.fulfill({ body: 'ok' }));
  await page.locator('.wishes a').first().click();
  const [opened] = await Promise.all([
    page.context().waitForEvent('page'),
    dialog.getByRole('link', { name: 'Abrir' }).click(),
  ]);
  expect(opened.url()).toBe('https://www.example.com/regalo');
  await expect(dialog).toHaveCount(0);
});

test('one phone can be in two groups as different people', async ({ page, request }) => {
  const family = await createGroup(request, { people: FAMILY });
  const friends = await createGroup(request, { people: ['Javi', 'Lola', 'Nico'] });
  await claim(page, family, 'Ana');
  await answer(page);
  await claim(page, friends, 'Lola');
  await answer(page);
  await openLink(page, family);
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible();
  await openLink(page, friends);
  await expect(page.getByRole('heading', { name: 'Hola, Lola' })).toBeVisible();
});

test('broken and unknown links explain what to do', async ({ page }) => {
  await page.goto('/#abc');
  await expect(page.getByRole('heading', { name: 'Este enlace no funciona' })).toBeVisible();
  await page.goto('/#AAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.getByRole('heading', { name: 'Este grupo ya no existe' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('¿Te han invitado a un amigo invisible? Entra con el enlace de su grupo.')).toBeVisible();
});
