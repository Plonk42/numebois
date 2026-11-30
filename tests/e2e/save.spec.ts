import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { SAVE_SCHEMA_VERSION } from '../../src/save/save';
import { current, driver, reserveLabel as fullReserveLabel, startTrail } from './helpers';

async function answerRight(page: Page) {
  const exercise = await current(page);
  await driver(exercise.input).answer(page, exercise.input, exercise.answer);
}

async function openParentMenu(page: Page) {
  // In one task: the taps are as close as can be, whatever the load of the machine.
  await page.locator('#reserve').evaluate((reserve) => {
    for (let i = 0; i < 10; i++) {
      reserve.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    }
  });
  await expect(page.locator('#parent-menu')).toBeVisible();
  // It opens on the child's progress; the export and the import are in the settings.
  await page.getByRole('button', { name: 'Réglages' }).click();
}

const reserveLabel = (leaves: number) =>
  `Réserve : ${leaves} feuille${leaves > 1 ? 's' : ''}, 0 graine dorée`;
const basketLabel = (leaves: number) => `Panier : ${leaves} feuille${leaves > 1 ? 's' : ''}`;

test('la progression et la réserve survivent au rechargement ; export et import', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?seed=3&name=');
  await page.evaluate(() => window.__numebois!.ready);
  await startTrail(page);
  const reserve = page.locator('#reserve');
  const basket = page.locator('#question .basket');
  for (let i = 1; i <= 2; i++) {
    await answerRight(page);
    await expect(basket).toHaveAttribute('aria-label', basketLabel(i));
    await expect(reserve).toHaveAttribute('aria-label', reserveLabel(0));
    await expect(page.locator('#question .praise')).toHaveCount(0);
  }

  // A short press does nothing; a long one opens the parent menu.
  await reserve.click();
  await expect(page.locator('#parent-menu')).toHaveCount(0);
  await openParentMenu(page);
  // The screen as the game sees it, read on the tablet to calibrate these tests.
  await expect(page.locator('#parent-menu .screen')).toHaveText(
    'Écran : 1280 × 800 px, ×1 (1280 × 800)',
  );
  // The commit that runs, to check what the tablet has installed.
  await expect(page.locator('#parent-menu .version')).toHaveText(
    /^Version : [0-9a-f]{7,} \(\d{4}-\d{2}-\d{2}\)$/,
  );
  await page.getByRole('button', { name: 'Court (6)' }).click();
  await expect(page.getByRole('button', { name: 'Court (6)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // The quality of the rendering, kept on the device (not in the save).
  await expect(page.getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Basse' }).click();
  await expect(page.getByRole('button', { name: 'Basse' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__numebois!.counters())).toMatchObject({
    quality: 'low',
    autoQuality: false,
  });
  // The landscape behind a question, on trial: stopped in the tests, animated when chosen.
  const frozen = async () => (await page.evaluate(() => window.__numebois!.view())).frozen;
  await expect(page.getByRole('button', { name: 'Arrêté' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect.poll(frozen).toBe(true);
  await page.getByRole('button', { name: 'Animé' }).click();
  await expect(page.getByRole('button', { name: 'Animé' })).toHaveAttribute('aria-pressed', 'true');
  expect(await frozen()).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('numebois.freezeLandscape'))).toBe('0');
  await page.getByRole('button', { name: 'Arrêté' }).click();
  await expect.poll(frozen).toBe(true);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exporter la sauvegarde' }).click(),
  ]);
  const exported = await (await download.createReadStream()).toArray();
  const json = Buffer.concat(exported).toString('utf8');
  expect(JSON.parse(json)).toMatchObject({ leaves: 2, seeds: 0, trailLength: 'short' });
  expect(JSON.parse(json).progress[0]).toMatchObject({ skill: 'numbers.write-digits' });
  await test.info().attach('menu parent', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });

  // A file that is not a save is refused with a reason.
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Importer une sauvegarde' }).click(),
  ]);
  await chooser.setFiles({
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expect(page.locator('#parent-menu .message')).toContainText('Import refusé');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator('#parent-menu')).toHaveCount(0);

  // The trail is left halfway: the leaves of the basket are in the reserve.
  await page.reload();
  await page.evaluate(() => window.__numebois!.ready);
  await expect(reserve).toHaveAttribute('aria-label', reserveLabel(2));
  await expect(page.locator('#trail .stone')).toHaveCount(6);
  expect(await page.evaluate(() => window.__numebois!.counters())).toMatchObject({
    quality: 'low',
    autoQuality: false,
  });

  // Importing the exported save brings it back after a reload. Between two trails, the long
  // press opens the parent menu too, without the shop under it.
  await openParentMenu(page);
  await expect(page.locator('#shop')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await startTrail(page);
  await answerRight(page);
  await expect(basket).toHaveAttribute('aria-label', basketLabel(1));
  await expect(reserve).toHaveAttribute('aria-label', reserveLabel(2));
  await openParentMenu(page);
  const [again] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Importer une sauvegarde' }).click(),
  ]);
  await Promise.all([
    page.waitForEvent('load'),
    again.setFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(json) }),
  ]);
  await page.evaluate(() => window.__numebois!.ready);
  await expect(reserve).toHaveAttribute('aria-label', reserveLabel(2));
  expect(errors).toEqual([]);
});

/** Everything in the game's IndexedDB store, by key. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, string>>((resolve, reject) => {
        const request = indexedDB.open('numebois', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('kv');
        request.onsuccess = () => {
          const store = request.result.transaction('kv').objectStore('kv');
          const keys = store.getAllKeys();
          const values = store.getAll();
          values.onsuccess = () =>
            resolve(Object.fromEntries(keys.result.map((k, i) => [String(k), values.result[i]])));
          values.onerror = () => reject(new Error('lecture impossible'));
        };
      }),
  );

const FIXTURES = new URL('../fixtures/saves/', import.meta.url);
for (const file of readdirSync(FIXTURES).filter((f) => /^schema-\d+\.json$/.test(f))) {
  test(`la sauvegarde et l'Album de ${file} s'ouvrent et le jeu continue`, async ({ page }) => {
    const { album, ...save } = JSON.parse(readFileSync(new URL(file, FIXTURES), 'utf8')) as {
      album: unknown[];
      version: number;
      leaves: number;
      seeds: number;
      savedAt: string;
    };
    await page.goto('./?seed=3');
    await page.evaluate(() => window.__numebois!.ready);
    await page.evaluate(
      ([saveJson, albumJson]) =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open('numebois', 1);
          request.onsuccess = () => {
            const transaction = request.result.transaction('kv', 'readwrite');
            transaction.objectStore('kv').put(saveJson, 'numebois:save');
            transaction.objectStore('kv').put(albumJson, 'numebois:album');
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(new Error('écriture impossible'));
          };
        }),
      [JSON.stringify(save), JSON.stringify({ version: save.version, entries: album })],
    );
    await page.reload();
    await page.evaluate(() => window.__numebois!.ready);
    // The first name comes from the save; the reserve and the Album are there.
    await expect(page.locator('#naming')).toHaveCount(0);
    await expect(page.locator('#reserve')).toHaveAttribute(
      'aria-label',
      fullReserveLabel(save.leaves, save.seeds),
    );
    await expect(page.locator('#album-button')).toHaveCount(1);

    // The game writes the save upgraded; the original of an older version stays beside.
    await startTrail(page);
    await answerRight(page);
    await expect
      .poll(async () => JSON.parse((await stored(page))['numebois:save']).savedAt)
      .not.toBe(save.savedAt);
    const kept = await stored(page);
    expect(JSON.parse(kept['numebois:save']).version).toBe(SAVE_SCHEMA_VERSION);
    const copy = `numebois:save:v${save.version}`;
    if (save.version < SAVE_SCHEMA_VERSION) {
      expect(kept[copy]).toBe(JSON.stringify(save));
    } else {
      expect(kept[copy]).toBeUndefined();
    }
  });
}
