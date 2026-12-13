import { readFileSync } from 'node:fs';
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { DOMAINS } from '../../src/domains';

/**
 * A finger that scrolls a list, put down on one of its buttons: it slides slowly up, stops, then
 * lifts (no fling left to stop with the next touch).
 */
async function swipe(cdp: CDPSession, button: Locator) {
  const scrolled = () => button.evaluate((el) => el.closest('ul, .content')!.scrollTop);
  const before = await scrolled();
  const box = (await button.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const at = (dy: number, t: number) => ({ touchPoints: [{ x, y: y - dy }], timestamp: t });
  const start = Date.now() / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', ...at(0, start) });
  for (let i = 1; i <= 4; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      ...at(i * 50, start + i * 0.1),
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', ...at(200, start + 1) });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
    timestamp: start + 1.05,
  });
  // The list scrolled under the finger.
  await expect.poll(scrolled).toBeGreaterThan(before + 50);
}

/** Ten quick taps on the reserve: the parent menu. */
async function openDashboard(page: Page) {
  await page.locator('#reserve').evaluate((reserve) => {
    for (let i = 0; i < 10; i++) {
      reserve.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    }
  });
  await expect(page.locator('#parent-menu')).toBeVisible();
}

/** The frozen save of version 6, its Album filled with copies of its painting, and the Carnet full. */
async function loadFull(page: Page) {
  const { album, ...save } = JSON.parse(
    readFileSync(new URL('../fixtures/saves/schema-6.json', import.meta.url), 'utf8'),
  ) as { album: unknown[]; version: number };
  const notebook = DOMAINS.flatMap((domain) => domain.lessons ?? []).map((lesson) => lesson.id);
  // Low quality: each touch waits for a frame of the landscape, drawn on the CPU here.
  await page.goto('./?seed=3&name=&quality=low');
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
    [
      JSON.stringify({ ...save, notebook, notebookChoices: [], settings: [] }),
      JSON.stringify({ version: save.version, entries: Array(9).fill(album[0]) }),
    ],
  );
  await page.reload();
  await page.evaluate(() => window.__numebois!.ready);
}

test('les listes qui défilent : un glissement sur un bouton fait défiler sans rien choisir, un appui agit (#238)', async ({
  page,
}) => {
  // About a minute on two CPU cores, as on CI: four lists, each touch waits for a frame.
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await loadFull(page);
  const cdp = await page.context().newCDPSession(page);

  // Parent menu, « Devoirs »: a notion to add in focus, swiped over, then touched.
  await openDashboard(page);
  const menu = page.locator('#parent-menu');
  await menu.getByRole('button', { name: 'Devoirs' }).tap();
  const focus = menu.locator('.homework-card');
  await expect(focus).toHaveCount(0);
  await menu.getByRole('button', { name: '+ Ajouter une notion' }).tap();
  const add = menu.locator('.notion-choices button').first();
  const name = await add.locator('.name').textContent();
  await swipe(cdp, add);
  await expect(menu.locator('.notion-choices').first()).toBeVisible();
  await expect(focus).toHaveCount(0);
  await test.info().attach('devoirs', { body: await page.screenshot(), contentType: 'image/png' });
  await menu.locator('.notion-choices button', { hasText: name! }).first().tap();
  await expect(focus).toHaveCount(1);

  // « Notions »: a mode of a notion, swiped over, then touched.
  await menu.getByRole('button', { name: 'Notions' }).tap();
  const mode = menu.locator('.tab.notions tbody tr').nth(2).locator('.modes button').last();
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  await swipe(cdp, mode);
  await expect(mode).toHaveAttribute('aria-pressed', 'false');
  await mode.tap();
  await expect(mode).toHaveAttribute('aria-pressed', 'true');
  await menu.getByRole('button', { name: 'Fermer' }).tap();
  await expect(menu).toHaveCount(0);

  // The Album: a painting swiped over stays closed; touched, it opens.
  await page.locator('#album-button').tap();
  const album = page.locator('#album');
  const painting = album.locator('.pages button').nth(3);
  await swipe(cdp, painting);
  await expect(album).toBeVisible();
  await expect(page.locator('#album-page')).toHaveCount(0);
  await painting.tap();
  await expect(page.locator('#album-page')).toBeVisible();
  await expect(album).toHaveCount(0);
  await page.locator('#album-page').getByRole('button', { name: 'Retour à l’album' }).tap();
  await album.getByRole('button', { name: 'Fermer' }).tap();
  await expect(album).toHaveCount(0);

  // The Carnet: a page swiped over stays closed; touched, its astuce plays.
  await page.locator('#notebook-button').tap();
  const notebook = page.locator('#notebook');
  const page3 = notebook.locator('.pages button').nth(2);
  const title = (await page3.locator('b').textContent())!;
  await swipe(cdp, page3);
  await expect(notebook).toBeVisible();
  await expect(page.locator('#question')).toHaveCount(0);
  await page3.tap();
  await expect(page.locator('#question header')).toHaveText(title);
  expect(errors).toEqual([]);
});
