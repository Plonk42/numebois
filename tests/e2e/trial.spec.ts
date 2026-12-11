import { expect, test, type Page } from '@playwright/test';
import { answered, current, driver, game, loadSave, reserveLabel, startTrail } from './helpers';

/** Everything the game keeps in IndexedDB: the save, the Album, the copies of older versions. */
const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const request = indexedDB.open('numebois', 1);
        request.onsuccess = () => {
          const store = request.result.transaction('kv').objectStore('kv');
          const keys = store.getAllKeys();
          const values = store.getAll();
          values.onsuccess = () => {
            request.result.close();
            resolve(
              Object.fromEntries(keys.result.map((key, i) => [String(key), values.result[i]])),
            );
          };
        };
        request.onerror = () => reject(new Error('lecture impossible'));
      }),
  );

const tapReserve = (page: Page, taps: number) =>
  page.locator('#reserve').evaluate((reserve, taps) => {
    for (let i = 0; i < taps; i++) {
      reserve.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    }
  }, taps);

test('le mode essai du parent : réglages, défi, achat et sentier, sans rien enregistrer (#219)', async ({
  page,
}) => {
  test.setTimeout(360_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let now = new Date('2026-11-25T10:00:00').getTime();
  const start = now;
  await page.clock.setFixedTime(now);
  await page.goto('./?stage=0&name=Zébulon');
  await page.evaluate(() => window.__numebois!.ready);
  // The tables acquired: the squirrel has a challenge; leaves for a shoot.
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-23T10:00:00.000Z',
    leaves: 30,
    seeds: 1,
    trailLength: 'short',
    progress: [
      {
        skill: 'times-tables.products',
        stage: 'acquired',
        level: 4,
        recent: [],
        box: 0,
        due: 900_000,
      },
    ],
    facts: [],
    history: [],
    // The taps that open the parent menu open the shop first: nothing new to keep.
    shopSeen: true,
  });
  // The game wrote its save once (at the wall clock): the state of the child's game.
  await expect
    .poll(async () => JSON.parse(String((await stored(page))['numebois:save'])).savedAt)
    .toBe(new Date(now).toISOString());
  const before = await stored(page);

  // The parent menu opens the trial: a frame and its name on every screen, over nothing to touch.
  await tapReserve(page, 10);
  const menu = page.locator('#parent-menu');
  await menu.getByRole('button', { name: 'Essayer sans rien enregistrer' }).click();
  await expect(menu.locator('.message.trial')).toContainText('rien n’est enregistré');
  await expect(menu.getByRole('button', { name: 'Importer une sauvegarde' })).toHaveCount(0);
  const banner = page.locator('#trial');
  await expect(banner).toContainText('Essai : rien n’est enregistré');
  await expect(banner).toHaveCSS('pointer-events', 'none');
  // The parent's settings apply to this game alone: a notion in focus, the speed asked.
  await menu.getByRole('button', { name: 'Notions' }).click();
  await menu
    .locator('.notions .skills:not(.recommended) tr[data-skill="mental-math.sums"]')
    .getByRole('button', { name: 'Focus' })
    .click();
  await menu.getByRole('button', { name: 'Réglages' }).click();
  await menu.getByRole('button', { name: 'Souple' }).click();
  await menu.getByRole('button', { name: 'Fermer' }).click();
  await expect(menu).toHaveCount(0);

  // A challenge with the squirrel, to its end.
  await page.getByRole('button', { name: 'Défi' }).click();
  const offer = page.locator('#challenge-offer');
  for (let i = 0; i < 6 && !(await offer.innerText()).includes('30 secondes'); i++) {
    const shown = await offer.innerText();
    await offer.getByRole('button', { name: 'Un autre' }).click();
    await expect(offer).not.toHaveText(shown);
  }
  await offer.getByRole('button', { name: 'D’accord !' }).click();
  for (let i = 0; i < 2; i++) {
    const exercise = await current(page);
    await expect(banner).toBeVisible();
    await driver(exercise.input).answer(page, exercise.input, exercise.answer);
    await answered(page, exercise);
  }
  // The sun counts only while a question waits: it sets on the next one.
  await current(page);
  now += 31_000;
  await page.clock.setFixedTime(now);
  const end = page.locator('#challenge-end');
  await end.getByRole('button', { name: 'J’ai fini' }).click();
  await expect(page.locator('#trail-end')).toHaveCount(0, { timeout: 40_000 });

  // A shoot bought and planted.
  await page.locator('#reserve').click();
  await page
    .locator('#shop')
    .getByRole('button', { name: /^Une pousse,/ })
    .click();
  const spots = page.getByRole('button', { name: 'Planter ici' });
  await spots.first().tap();
  await expect(spots).toHaveCount(0);
  await expect.poll(async () => (await game(page)).grown).toBe(1);
  await page.locator('#shop').getByRole('button', { name: 'Fermer' }).click();

  // The trail, its notion in focus first.
  await startTrail(page);
  for (let i = 0; i < 3; i++) {
    const exercise = await current(page);
    await driver(exercise.input).answer(page, exercise.input, exercise.answer);
    await answered(page, exercise);
  }
  expect(await stored(page)).toEqual(before);
  await test.info().attach('essai', { body: await page.screenshot(), contentType: 'image/png' });

  // The way back from the parent menu, even during a question: the child's game as it was, the
  // save and the Album untouched (the clock back where it was: the game writes its save again,
  // the same).
  await page.clock.setFixedTime(start);
  await tapReserve(page, 10);
  const reloaded = page.waitForEvent('load');
  await menu.getByRole('button', { name: 'Revenir à sa partie' }).click();
  await reloaded;
  await page.evaluate(() => window.__numebois!.ready);
  await expect(banner).toHaveCount(0);
  await expect(page.locator('#reserve')).toHaveAttribute('aria-label', reserveLabel(30, 1));
  expect(await page.evaluate(() => window.__numebois!.describe().elements)).toEqual([]);
  await expect.poll(() => stored(page)).toEqual(before);
  expect(errors).toEqual([]);
});
