// Testovacie scenáre GUI (TS.01 – TS.13) – kroky robí prehliadač rovnako ako používateľ.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const SHOTS = path.join(__dirname, '..', 'e2e-screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
let n = 0;
const uniq = () => `t${Date.now().toString(36)}${++n}@example.com`;

// snímka obrazovky: pripojí sa k reportu a uloží do e2e-screenshots/
async function shot(page, name) {
  const info = test.info();
  const id = info.title.split(' ')[0];
  const buf = await page.screenshot();
  await info.attach(name, { body: buf, contentType: 'image/png' });
  fs.writeFileSync(path.join(SHOTS, `${id}_${name}.png`), buf);
}

async function register(page, name = 'Testovací Autor', email = uniq()) {
  const r = await page.request.post('/api/register', { data: { name, email, password: 'heslo1234' } });
  expect(r.status()).toBe(201);
  await page.goto('/');
  await expect(page.locator('#sb')).toContainText(name);
  return email;
}

async function newEntry(page, title, body) {
  await page.getByRole('button', { name: 'Nový zápis' }).click();
  await page.locator('#e-title').fill(title);
  await page.locator('#e-body').fill(body);
  await page.getByRole('button', { name: 'Uložiť' }).click();
  await expect(page.locator('#dt h1, #dt h2').first()).toContainText(title);
}

test('TS.01 Registrácia nového používateľa (UC.01)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Registrácia' }).click();
  await page.locator('#a-name').fill('Mária Nová');
  await page.locator('#a-email').fill(uniq());
  await page.locator('#a-pass').fill('heslo1234');
  await shot(page, '1_formular');
  await page.locator('#auth-form button[type=submit], #auth-form .btn.primary').first().click();
  await expect(page.locator('#sb')).toContainText('Mária Nová');
  await shot(page, '2_prihlaseny');
});

test('TS.02 Prihlásenie – nesprávne a správne heslo (UC.02)', async ({ page }) => {
  const email = await register(page, 'Ján Prihlásenie');
  await page.locator('[data-action=logout]').click();
  await page.locator('#a-email').fill(email);
  await page.locator('#a-pass').fill('zleheslo');
  await page.locator('#auth-form .btn.primary').first().click();
  await expect(page.locator('#auth-form')).toContainText(/nesprávn/i);
  await shot(page, '1_chyba');
  await page.locator('#a-email').fill(email);
  await page.locator('#a-pass').fill('heslo1234');
  await page.locator('#auth-form .btn.primary').first().click();
  await expect(page.locator('#sb')).toContainText('Ján Prihlásenie');
  await shot(page, '2_prihlaseny');
});

test('TS.03 Vytvorenie denníka (UC.03)', async ({ page }) => {
  await register(page);
  await page.locator('[data-action=new-diary]').click();
  await page.locator('.modal input[name=name]').fill('Cestovanie');
  await shot(page, '1_dialog');
  await page.locator('.modal').getByRole('button', { name: 'Vytvoriť' }).click();
  await expect(page.locator('#sb')).toContainText('Cestovanie');
  await shot(page, '2_vytvoreny');
});

test('TS.04 Napísanie zápisu a kľúčové slová (UC.08)', async ({ page }) => {
  await register(page);
  await page.getByRole('button', { name: 'Nový zápis' }).click();
  await page.locator('#e-title').fill('Výlet na Rysy');
  await page.locator('#e-body').fill('Na Rysy sme vyšli z Popradského plesa. Výhľad z Rysov bol nádherný, výlet sa vydaril.');
  await shot(page, '1_editor');
  await page.getByRole('button', { name: 'Uložiť' }).click();
  await expect(page.locator('.keywords')).toBeVisible();
  await expect(page.locator('.keywords')).toContainText(/výlet|rys/i);
  await expect(page.locator('#ls')).toContainText('Výlet na Rysy');
  await shot(page, '2_ulozeny');
});

test('TS.05 Úprava zápisu a evidencia, kto upravil (UC.10)', async ({ page }) => {
  await register(page, 'Eva Upravuje');
  await newEntry(page, 'Pôvodný nadpis', 'Pôvodný text zápisu.');
  await page.getByRole('button', { name: 'Upraviť' }).click();
  await page.locator('#e-title').fill('Upravený nadpis');
  await page.getByRole('button', { name: 'Uložiť' }).click();
  await expect(page.locator('#dt')).toContainText('Upravený nadpis');
  await expect(page.locator('#dt')).toContainText('Naposledy upravil(a) Eva Upravuje');
  await shot(page, '1_upraveny');
});

test('TS.06 Označenie dôležitého zápisu a prehľad Dôležité (UC.11, UC.12)', async ({ page }) => {
  await register(page);
  await newEntry(page, 'Dôležitá vec', 'Nezabudnúť na termín odovzdania.');
  await page.locator('[data-action=toggle-important]').click();
  await expect(page.locator('[data-action=toggle-important]')).toContainText('Dôležitý');
  await page.locator('[data-action=open-view][data-type=important]').click();
  await expect(page.locator('#ls')).toContainText('Dôležitá vec');
  await shot(page, '1_dolezite');
});

test('TS.07 Vyhľadanie bez diakritiky a podľa dátumu (UC.14)', async ({ page }) => {
  await register(page);
  await newEntry(page, 'Chata v Tatrách', 'Víkend na chate pod Kriváňom.');
  await newEntry(page, 'Škola', 'Prednáška o stavových diagramoch.');
  await page.locator('#q').fill('tatry');
  await expect(page.locator('#ls')).toContainText('Chata v Tatrách');
  await expect(page.locator('#ls')).not.toContainText('Prednáška');
  await shot(page, '1_slovo');
  const y = new Date().getFullYear();
  await page.locator('#q').fill(`${y} diagram`);
  await expect(page.locator('#ls')).toContainText('Škola');
  await shot(page, '2_datum_a_slovo');
});

test('TS.08 Zmazanie do archívu a obnovenie (UC.15, UC.16)', async ({ page }) => {
  await register(page);
  await newEntry(page, 'Na zmazanie', 'Tento zápis zmažem a obnovím.');
  await page.locator('[data-action=delete]').click();
  await shot(page, '1_potvrdenie');
  await page.locator('.modal [data-x=yes]').click();
  await expect(page.locator('#ls')).not.toContainText('Na zmazanie');
  await page.locator('[data-action=open-view][data-type=archive]').click();
  await page.locator('#ls .item', { hasText: 'Na zmazanie' }).click();
  await shot(page, '2_archiv');
  await page.locator('[data-action=restore]').click();
  await page.locator('#sb [data-type=diary]').first().click();
  await expect(page.locator('#ls')).toContainText('Na zmazanie');
  await shot(page, '3_obnoveny');
});

test('TS.09 Zabezpečenie denníka heslom, zamknutie a odomknutie (UC.06, UC.05)', async ({ page }) => {
  await register(page);
  await newEntry(page, 'Tajomstvo', 'Toto nesmie nikto vidieť.');
  await page.locator('[data-action=diary-settings]').click();
  await page.locator('.modal input[value=password]').check();
  await page.locator('.modal input[name=password]').fill('1234');
  await shot(page, '1_nastavenia');
  await page.locator('.modal').getByRole('button', { name: 'Uložiť' }).click();
  await page.locator('[data-action=lock-diary]').click();
  await expect(page.locator('#unlock-form')).toBeVisible();
  await expect(page.locator('#ls')).not.toContainText('Tajomstvo');
  await shot(page, '2_zamknuty');
  await page.locator('#unlock-form input').fill('zle');
  await page.locator('#unlock-form button').click();
  await expect(page.locator('#unlock-err')).not.toBeEmpty();
  await page.locator('#unlock-form input').fill('1234');
  await page.locator('#unlock-form button').click();
  await expect(page.locator('#ls')).toContainText('Tajomstvo');
  await shot(page, '3_odomknuty');
});

test('TS.10 Zdieľanie e-mailom a úprava spolupracovníkom (UC.19, UC.10)', async ({ browser }) => {
  const autor = await (await browser.newContext()).newPage();
  const spolu = await (await browser.newContext()).newPage();
  const emailSpolu = await register(spolu, 'Peter Spolupracovník');
  await register(autor, 'Jana Autorka');
  await newEntry(autor, 'Spoločný zápis', 'Plán tímového stretnutia.');
  await autor.locator('[data-action=share]').click();
  await autor.locator('.modal input[name=email]').fill(emailSpolu);
  await autor.locator('.modal input[value=edit]').check();
  await shot(autor, '1_zdielanie');
  await autor.locator('.modal').getByRole('button', { name: 'Poslať e-mailom' }).click();
  await expect(autor.locator('#toasts')).toContainText('Zápis bol zdieľaný s Peter Spolupracovník');
  await spolu.reload();
  await spolu.locator('[data-action=open-view][data-type=shared]').click();
  await spolu.locator('#ls .item', { hasText: 'Spoločný zápis' }).click();
  await spolu.getByRole('button', { name: 'Upraviť' }).click();
  await spolu.locator('#e-body').fill('Plán tímového stretnutia. Doplnil Peter.');
  await spolu.getByRole('button', { name: 'Uložiť' }).click();
  await expect(spolu.locator('#dt')).toContainText('Doplnil Peter');
  await shot(spolu, '2_spolupracovnik');
  await expect(autor.locator('#dt')).toContainText('Doplnil Peter', { timeout: 5000 }); // synchronizácia k autorovi
  await shot(autor, '3_autor_vidi_zmenu');
});

test('TS.11 Synchronizácia medzi dvoma zariadeniami do 2 s (S.13)', async ({ browser }) => {
  const ctx = await browser.newContext();
  const pc = await ctx.newPage();
  await register(pc, 'Synchro Test');
  const mobil = await ctx.newPage();
  await mobil.setViewportSize({ width: 390, height: 800 });
  await mobil.goto('/');
  await expect(mobil.locator('.sync')).toContainText('Synchronizované');
  await newEntry(pc, 'Zápis z počítača', 'Má sa objaviť aj v mobile.');
  const t0 = Date.now();
  await expect(mobil.locator('#ls')).toContainText('Zápis z počítača', { timeout: 2000 });
  test.info().annotations.push({ type: 'čas synchronizácie', description: `${Date.now() - t0} ms` });
  await shot(mobil, '1_mobil_po_synchronizacii');
});

test('TS.12 Export zápisu do TXT (UC.21)', async ({ page }) => {
  await register(page);
  await newEntry(page, 'Ťažký deň', 'Čučoriedky, ľad, ôsmy – diakritika musí ostať.');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action=export][data-format=txt]').click()]);
  const file = await dl.path();
  const text = fs.readFileSync(file, 'utf8');
  expect(text).toContain('Čučoriedky, ľad, ôsmy');
  await test.info().attach('export.txt', { body: text, contentType: 'text/plain' });
  await shot(page, '1_export');
});

test('TS.13 Mobil 360 px bez vodorovného posúvania (S.20)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await register(page);
  await newEntry(page, 'Zápis z mobilu', 'Krátky text.');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(360);
  await shot(page, '1_mobil');
});

// ---- scenár prototypu (Prostredie prototypu): zdieľanie zápisu – 1 úspešný a 2 neúspešné priebehy ----
test('TS.14 Zdieľanie neregistrovanému príjemcovi – neúspešný (UC.19)', async ({ page }) => {
  await register(page, 'Jana Autorka');
  await newEntry(page, 'Zápis na zdieľanie', 'Text, ktorý chcem poslať.');
  await page.locator('[data-action=share]').click();
  await page.locator('.modal input[name=email]').fill('nikto@neexistuje.sk');
  await page.locator('.modal').getByRole('button', { name: 'Poslať e-mailom' }).click();
  await expect(page.locator('.modal .error-text')).toContainText('Používateľ s týmto e-mailom nemá účet v aplikácii.');
  await shot(page, '1_chyba_neregistrovany');
});

test('TS.15 Zdieľanie samému sebe – neúspešný (UC.19, E.12)', async ({ page }) => {
  const email = await register(page, 'Jana Autorka');
  await newEntry(page, 'Zápis na zdieľanie', 'Text, ktorý chcem poslať.');
  await page.locator('[data-action=share]').click();
  await page.locator('.modal input[name=email]').fill(email);
  await page.locator('.modal').getByRole('button', { name: 'Poslať e-mailom' }).click();
  await expect(page.locator('.modal .error-text')).toContainText('Zápis nemôžete zdieľať sám so sebou.');
  await shot(page, '1_chyba_sebe');
});
