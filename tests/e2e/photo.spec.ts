import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { apart, boxes, game, loadSave } from './helpers';

const PHOTO_NAME = /^paysage-\d{4}-\d{2}-\d{2}-\d{2}h\d{2}-\d{2}\.jpg$/;

/** Takes a photo with the camera button: the file the device keeps, and its size in bytes. */
async function takePhoto(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Prendre une photo' }).click();
  const file = await download;
  const bytes = readFileSync((await file.path())!);
  // A JPEG: it opens in any gallery.
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  return { name: file.suggestedFilename(), size: bytes.length };
}

test('prendre le paysage en photo, au cadrage ou en promenade', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?seed=3&name=');
  await page.evaluate(() => window.__numebois!.ready);
  const camera = page.locator('#photo-button');
  await expect(camera).toBeVisible();
  // Under the sound button, as big as it.
  const [[button], [sound]] = await Promise.all(
    ['#photo-button', '#sound-toggle'].map((s) => boxes(page, s)),
  );
  expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(56);
  expect(apart(button, sound)).toBe(true);
  expect(Math.round(button.x)).toBe(Math.round(sound.x));

  const photo = await takePhoto(page);
  expect(photo.name).toMatch(PHOTO_NAME);
  // The whole screen of the landscape, not a thumbnail.
  expect(photo.size).toBeGreaterThan(30_000);
  await expect(page.locator('#photo-said')).toHaveText('Ta photo est dans la galerie.');
  await test.info().attach('photo', { body: await page.screenshot(), contentType: 'image/png' });
  await expect(page.locator('#photo-said')).toHaveCount(0, { timeout: 10_000 });

  // During a trail, no camera: one thing at a time.
  await page.getByRole('button', { name: 'Chemin du progrès' }).click();
  await expect.poll(async () => (await game(page)).phase).toBe('asking');
  await expect(camera).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('un tableau de l’Album change de saison et la garde, et se prend en photo', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?seed=3&name=');
  await page.evaluate(() => window.__numebois!.ready);
  const framed = {
    biome: 'clearing',
    seed: 5,
    stage: 11,
    season: 'summer',
    seasons: ['summer', 'winter'],
    night: 'owned',
    elements: Array.from({ length: 22 }, (_, slot) => ({ slot, day: 1 })),
    animals: [],
  };
  await page.evaluate(
    (json) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('numebois', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('kv');
        request.onsuccess = () => {
          const transaction = request.result.transaction('kv', 'readwrite');
          transaction.objectStore('kv').put(json, 'numebois:album');
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(new Error('écriture impossible'));
        };
      }),
    JSON.stringify({
      version: 6,
      entries: [
        {
          description: framed,
          started: 0,
          finished: 3,
          acquired: [],
          automated: [],
          picture: 'data:image/png;base64,iVBORw0KGgo=',
        },
      ],
    }),
  );
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-28T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'short',
    progress: [],
    facts: [],
    history: [],
  });
  const describe = () => page.evaluate(() => window.__numebois!.describe());
  const inProgress = await describe();
  // A single season in the painting in progress: no bar.
  const picker = page.locator('#seasons');
  await expect(picker).toHaveCount(0);

  await page.locator('#album-button').click();
  await page.locator('#album .pages button').first().click();
  await expect(page.locator('#album-page')).toBeVisible();
  expect(await describe()).toMatchObject({ seed: 5, season: 'summer', night: 'owned' });
  // The seasons the painting had, and its night.
  await expect
    .poll(() =>
      picker.getByRole('button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label'))),
    )
    .toEqual(['L’été', 'L’hiver', 'La nuit']);
  const winter = picker.getByRole('button', { name: 'L’hiver' });
  await winter.click();
  await expect(winter).toHaveAttribute('aria-pressed', 'true');
  await expect(winter).toBeEnabled();
  expect(await describe()).toMatchObject({ seed: 5, season: 'winter', night: 'owned' });
  await expect.poll(async () => (await game(page)).phase).toBe('visiting');
  // The camera stays, in the first place under the sound button: the card leaves it room.
  // `boxes` follows the order of the page: one selector each.
  const [[button], [sound], [sheet], [bar]] = await Promise.all(
    ['#photo-button', '#sound-toggle', '#album-page', '#seasons'].map((s) => boxes(page, s)),
  );
  expect(Math.round(button.x)).toBe(Math.round(sound.x));
  for (const other of [sound, sheet, bar]) expect(apart(button, other)).toBe(true);
  expect((await takePhoto(page)).name).toMatch(PHOTO_NAME);
  await test.info().attach('visite en hiver', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });

  // The Album keeps the season chosen, its picture taken again, after a reload too; the
  // painting in progress has not moved.
  const thumbnail = page.locator('#album .pages img');
  await page.getByRole('button', { name: 'Retour à l’album' }).click();
  await expect(thumbnail).toHaveAttribute('src', /^data:image\/webp;base64,/);
  // Written in IndexedDB before the reload.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const request = indexedDB.open('numebois', 1);
            request.onsuccess = () => {
              const read = request.result.transaction('kv').objectStore('kv').get('numebois:album');
              read.onsuccess = () => resolve(String(read.result));
            };
          }),
      ),
    )
    .toContain('"season":"winter"');
  await page.reload();
  await page.evaluate(() => window.__numebois!.ready);
  await page.locator('#album-button').click();
  await expect(thumbnail).toHaveAttribute('src', /^data:image\/webp;base64,/);
  await page.locator('#album .pages button').first().click();
  await expect(picker.getByRole('button', { name: 'L’hiver' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await describe()).toMatchObject({ seed: 5, season: 'winter' });
  await page.getByRole('button', { name: 'Retour à l’album' }).click();
  await page.locator('#album').getByRole('button', { name: 'Fermer' }).click();
  await expect(picker).toHaveCount(0);
  expect(await describe()).toEqual(inProgress);
  expect(errors).toEqual([]);
});
