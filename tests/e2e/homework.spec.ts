import { expect, test, type Page } from '@playwright/test';
import { answered, current, driver, game, loadSave } from './helpers';

/** Ten quick taps on the reserve: the child does not open it by chance. */
async function openDashboard(page: Page) {
  // In one task: the taps are as close as can be, whatever the load of the machine.
  await page.locator('#reserve').evaluate((reserve) => {
    for (let i = 0; i < 10; i++) {
      reserve.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    }
  });
  await expect(page.locator('#parent-menu')).toBeVisible();
}

const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ settings: unknown[]; requests: unknown; notebookChoices: unknown }>(
        (resolve) => {
          const request = indexedDB.open('numebois', 1);
          request.onsuccess = () => {
            const get = request.result.transaction('kv').objectStore('kv').get('numebois:save');
            get.onsuccess = () => {
              request.result.close();
              resolve(JSON.parse(String(get.result)));
            };
          };
        },
      ),
  );

/** The homework of the week (#54): set on the tablet, then the child plays the trail. */
test('les devoirs de la semaine : focus jusqu’à une date, astuce et défi au prochain sentier', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?stage=0&name=&seed=3');
  await page.evaluate(() => window.__numebois!.ready);
  const day = await page.evaluate(() =>
    Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000),
  );
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-23T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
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
      // Already met: a notion opening on the trail would keep its astuce for itself (#208).
      {
        skill: 'mental-math.nine-eleven',
        stage: 'learning',
        level: 0,
        recent: [],
        box: 0,
        due: null,
      },
    ],
    facts: [],
    history: [],
  });
  await expect(page.locator('#notebook-button')).toHaveCount(0);
  await openDashboard(page);
  const menu = page.locator('#parent-menu');
  await menu.getByRole('button', { name: 'Devoirs' }).click();

  // « Ajouter ou enlever 9, 11, 19, 28… » in focus for a week, one more day; an astuce, a challenge.
  await menu.getByRole('button', { name: '+ Ajouter une notion' }).click();
  await menu
    .locator('.notion-choices')
    .getByRole('button', { name: 'Ajouter ou enlever 9, 11, 19, 28…' })
    .click();
  const focus = menu.locator('.homework-card[data-skill="mental-math.nine-eleven"]');
  await expect(focus).toContainText('Jusqu’au');
  await expect(focus).toContainText('En cours, niveau 1 sur');
  await focus.getByRole('button', { name: 'Un jour de plus' }).click();
  // Its own astuces on its card; another one from the list replaces it.
  const own = focus.getByRole('group', { name: 'Astuce : Ajouter ou enlever 9, 11, 19, 28…' });
  await own.getByRole('button').first().click();
  await expect(own.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  await menu.getByRole('button', { name: 'Choisir une astuce' }).click();
  await menu
    .getByRole('group', { name: 'Astuce à proposer' })
    .getByRole('button', { name: 'Le quadrillage de points' })
    .click();
  await expect(menu.locator('.lesson-asked')).toContainText('Le quadrillage de points');
  await expect(own.getByRole('button').first()).toHaveAttribute('aria-pressed', 'false');
  await menu
    .getByRole('group', { name: 'Défi à proposer' })
    .getByRole('button', { name: 'Les tables de multiplication' })
    .click();
  await test.info().attach('devoirs', { body: await page.screenshot(), contentType: 'image/png' });
  await menu.getByRole('button', { name: 'Régler le Carnet' }).click();
  await menu
    .getByRole('group', { name: 'Carnet : Ajouter 9 ou 11' })
    .getByRole('button', { name: 'Toujours' })
    .click();
  await menu.getByRole('button', { name: 'Retour' }).click();
  await expect(menu.locator('.homework .line', { hasText: 'Carnet' })).toContainText('1 toujours');
  const box = (await menu.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await menu.getByRole('button', { name: 'Fermer' }).click();
  await expect
    .poll(async () => {
      const { settings, requests, notebookChoices } = await saved(page);
      return { settings, requests, notebookChoices };
    })
    .toEqual({
      settings: [
        {
          skill: 'mental-math.nine-eleven',
          mode: 'focus',
          minLevel: 0,
          maxLevel: 6,
          until: day + 7,
        },
      ],
      requests: { lesson: 'times-tables.products/quadrillage', challenge: 'times-tables.products' },
      notebookChoices: [{ lesson: 'mental-math.nine-eleven/par-dix', shown: true }],
    });
  // The astuce shown in the Carnet before it is seen.
  await expect(page.locator('#notebook-button')).toBeVisible();

  // The next trail: Plume offers the astuce asked for; refusing costs nothing.
  await page.getByRole('button', { name: 'Chemin du progrès' }).click();
  const tip = page.locator('#lesson-offer');
  await expect(tip).toContainText('Le quadrillage de points');
  await tip.getByRole('button', { name: 'Non merci' }).click();
  // Half the trail at least on the homework, answered right.
  let homework = 0;
  for (;;) {
    await expect.poll(async () => (await game(page)).phase).toMatch(/^(asking|walking)$/);
    if ((await game(page)).phase === 'walking') break;
    const exercise = await current(page);
    if (exercise.skill === 'mental-math.nine-eleven') homework++;
    await driver(exercise.input).answer(page, exercise.input, exercise.answer);
    await answered(page, exercise);
  }
  expect(homework).toBeGreaterThanOrEqual((await game(page)).stones / 2);

  // After it, the squirrel comes with the challenge asked for (after the shop, if open).
  await expect(page.locator('#trail-end')).toHaveCount(0, { timeout: 30_000 });
  const offer = page.locator('#squirrel');
  if ((await offer.count()) === 0) {
    await page.locator('#reserve').click();
    await page.locator('#shop').getByRole('button', { name: 'Fermer' }).click();
  }
  await expect(offer).toContainText('Les tables de multiplication');
  await offer.getByRole('button', { name: 'Non merci' }).click();
  // Each one offered once.
  await expect
    .poll(async () => (await saved(page)).requests)
    .toEqual({ lesson: null, challenge: null });
  expect(errors).toEqual([]);
});

/** Levels narrowed on the homework card (#242) last the week, then the usual ones come back. */
test('les niveaux réglés sur la carte d’un devoir ne valent que pour le devoir', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-14T10:00:00'));
  await page.goto('./?stage=0&name=&seed=3&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  const day = await page.evaluate(() =>
    Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000),
  );
  const skill = 'mental-math.nine-eleven';
  // Levels 1 to 5 in the Notions tab, for good.
  const usual = { skill, mode: 'auto', minLevel: 0, maxLevel: 4 };
  await loadSave(page, {
    version: 6,
    savedAt: '2026-12-13T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'short',
    progress: [{ skill, stage: 'learning', level: 0, recent: [], box: 0, due: null }],
    facts: [],
    history: [],
    settings: [usual],
  });
  await openDashboard(page);
  const menu = page.locator('#parent-menu');
  await menu.getByRole('button', { name: 'Devoirs' }).click();
  await menu.getByRole('button', { name: '+ Ajouter une notion' }).click();
  await menu.locator(`.notion-choices [data-skill="${skill}"]`).click();
  const card = menu.locator(`.homework-card[data-skill="${skill}"]`);
  await expect(card.locator('.while')).toHaveText('Niveaux pour la durée du devoir');
  // For the week: levels 1 to 2.
  const lower = card.getByRole('button', { name: 'Plus haut : moins' });
  for (let i = 0; i < 3; i++) await lower.click();
  await expect(card.locator('.levels .level')).toHaveText(['1', '2']);
  await expect(card.locator('.while')).toHaveText('Niveaux pour la durée du devoir, puis 1 à 5');
  await test.info().attach('carte', { body: await page.screenshot(), contentType: 'image/png' });
  await menu.getByRole('button', { name: 'Fermer' }).click();
  await expect
    .poll(async () => (await saved(page)).settings)
    .toEqual([
      {
        ...usual,
        mode: 'focus',
        maxLevel: 1,
        until: day + 6,
        usual: { minLevel: 0, maxLevel: 4 },
      },
    ]);

  // The week is over: back to auto, with levels 1 to 5.
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00'));
  await page.reload();
  await page.evaluate(() => window.__numebois!.ready);
  await openDashboard(page);
  await menu.getByRole('button', { name: 'Notions', exact: true }).click();
  const row = menu.locator(`tr[data-skill="${skill}"]`);
  await expect(row.getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true');
  await expect(row.locator('.level')).toHaveText(['1', '5']);
  await menu.getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(async () => (await saved(page)).settings).toEqual([usual]);
  expect(errors).toEqual([]);
});
