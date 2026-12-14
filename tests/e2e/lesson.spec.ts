import { expect, test, type Page } from '@playwright/test';
import { DOMAINS } from '../../src/domains';
import { answered, current, driver, expectSlateLayout, game, loadSave } from './helpers';

/**
 * Plays the astuce on the slate to its end, as the child would: each explanation read, each
 * demo watched, each exercise answered right; the layout checked and captured at each step.
 */
async function playLesson(page: Page, name: string) {
  const card = page.locator('#question');
  const hint = card.locator('.hint');
  for (;;) {
    const { phase, lesson } = await game(page);
    if (phase !== 'lesson') return;
    await expectSlateLayout(page);
    await test.info().attach(`${name}, étape ${lesson!.step + 1}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    const { exercise, kind, step } = lesson!;
    if (kind === 'demo') await expect(hint).toContainText('Voilà !', { timeout: 30_000 });
    if (kind === 'try') {
      await driver(exercise!.input).answer(page, exercise!.input, exercise!.answer);
      await expect(hint).toContainText('Bravo !');
    }
    await card.getByRole('button', { name: 'Suivant' }).click();
    await expect
      .poll(async () => {
        const now = await game(page);
        return now.phase !== 'lesson' || now.lesson?.step !== step;
      })
      .toBe(true);
  }
}

for (const lesson of DOMAINS.flatMap((domain) => domain.lessons ?? [])) {
  test(`${lesson.id} : l’astuce jusqu’au bout, sa page dans le Carnet`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`./?lesson=${lesson.id}&name=Zébulon&seed=3&stage=0&quality=low`);
    await page.evaluate(() => window.__numebois!.ready);
    await expect(page.locator('#question header')).toHaveText(lesson.title);
    await playLesson(page, lesson.id);
    await expect(
      page.locator('#notebook').getByRole('button', { name: lesson.title }),
    ).toContainText('Nouvelle page');
    expect(errors).toEqual([]);
  });
}

/** A notion that opens brings its astuce first, then its first question (#51). */
test('la première astuce d’une notion avant sa première question', async ({ page }) => {
  await page.goto('./?stage=0&name=&seed=3&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  // « Décomposer » opened by the parent: the first trail starts with it.
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-23T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'normal',
    progress: [],
    facts: [],
    history: [],
    settings: [{ skill: 'numbers.decompose', mode: 'open', minLevel: 0, maxLevel: 3 }],
  });
  await page.getByRole('button', { name: 'Chemin du progrès' }).click();
  // Announced first, not offered: no question of the trail (#203).
  const announce = page.locator('#lesson-offer');
  await expect(announce).toContainText('Plume te montre une astuce !');
  await expect(announce).toContainText('La valeur des chiffres');
  await expect(announce.getByRole('button', { name: 'Non merci' })).toHaveCount(0);
  await announce.getByRole('button', { name: 'C’est parti !' }).click();
  await expect(page.locator('#question header')).toHaveText('La valeur des chiffres');
  await expect(page.locator('#question .lesson-badge')).toHaveText('Astuce de Plume');
  // Opened by the trail: played to its end, no cross to close it.
  await expect(page.locator('#question').getByRole('button', { name: 'Fermer' })).toHaveCount(0);
  await playLesson(page, 'première fois');
  // Then Plume says the questions come back.
  const end = page.locator('#lesson-end');
  await expect(end).toContainText('On reprend le chemin.');
  await expect(end).toContainText('Elle est rangée dans ton carnet.');
  await end.getByRole('button', { name: 'C’est parti !' }).click();
  const exercise = await current(page);
  expect(exercise.skill).toBe('numbers.decompose');
  await expect(page.locator('#question .lesson-badge')).toHaveCount(0);
  const now = await game(page);
  expect([now.stone, now.leaves]).toEqual([0, 0]);
});

/**
 * One astuce a trail, not a session (#208): two trails in a row open two notions, each with its
 * astuce before its first question; the astuce the parent asked for waits for a trail without one.
 */
test('deux sentiers d’affilée, deux notions ouvertes, deux astuces', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?stage=0&name=&seed=3&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-23T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'short',
    progress: [],
    facts: [],
    history: [],
    settings: [
      { skill: 'numbers.decompose', mode: 'open', minLevel: 0, maxLevel: 3 },
      { skill: 'time.read-clock', mode: 'open', minLevel: 0, maxLevel: 3 },
    ],
    requests: { lesson: 'times-tables.products/quadrillage', challenge: null },
  });
  const skillOf = new Map([
    ['La valeur des chiffres', 'numbers.decompose'],
    ['Les deux aiguilles', 'time.read-clock'],
  ]);
  const seen: string[] = [];
  for (let trail = 0; trail < 2; trail++) {
    await expect(page.locator('#trail-end')).toHaveCount(0, { timeout: 30_000 });
    await page.getByRole('button', { name: 'Chemin du progrès' }).click();
    let astuces = 0;
    for (;;) {
      await expect
        .poll(async () => (await game(page)).phase)
        .toMatch(/^(asking|walking|lesson-offer)$/);
      const { phase } = await game(page);
      if (phase === 'walking') break;
      if (phase === 'lesson-offer') {
        // Announced, never only offered: the notion that opens, not the parent's astuce.
        const announce = page.locator('#lesson-offer');
        await expect(announce).toContainText('Plume te montre une astuce !');
        await expect(announce.getByRole('button', { name: 'Non merci' })).toHaveCount(0);
        await announce.getByRole('button', { name: 'C’est parti !' }).click();
        // The probe is written after the DOM: wait for it.
        await expect.poll(async () => (await game(page)).phase).toBe('lesson');
        const title = (await page.locator('#question header').textContent())!;
        expect(skillOf.has(title)).toBe(true);
        seen.push(title);
        astuces++;
        await playLesson(page, title);
        await page.locator('#lesson-end').getByRole('button', { name: 'C’est parti !' }).click();
        expect((await current(page)).skill).toBe(skillOf.get(title));
        continue;
      }
      const exercise = await current(page);
      await driver(exercise.input).answer(page, exercise.input, exercise.answer);
      await answered(page, exercise);
    }
    expect(astuces).toBe(1);
  }
  expect(new Set(seen).size).toBe(2);
  expect(errors).toEqual([]);
});

/** The exercise on the slate, as the lesson player gives it to the widget. */
async function shownAddition(page: Page) {
  const { exercise } = (await game(page)).lesson!;
  return { input: exercise!.input, answer: exercise!.answer };
}

/** « Plume te montre une astuce » (#50): every kind of step, then a page of the Carnet. */
test('une astuce jusqu’au bout, puis sa page dans le Carnet', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?lesson=column-arithmetic.add/essai&name=Zébulon&seed=3&stage=0&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  const card = page.locator('#question');
  const hint = card.locator('.hint');
  const heading = card.locator('header');
  // The probe follows the widget's effects: its keys listen once the step has changed.
  const onward = async () => {
    const before = (await game(page)).lesson?.step;
    await card.getByRole('button', { name: 'Suivant' }).click();
    await expect
      .poll(async () => {
        const now = await game(page);
        return now.phase !== 'lesson' || now.lesson?.step !== before;
      })
      .toBe(true);
  };

  // Plume explains: a text, then a figure.
  await expect(heading).toHaveText('Essai d’astuce');
  await expect(card.locator('.statement')).toContainText('Plume te montre une astuce.');
  await expect(page.locator('#notebook-button')).toHaveCount(0);
  await expectSlateLayout(page);
  await onward();
  await expect(card.locator('.place-value')).toBeVisible();
  await page.keyboard.press('Enter');

  // The keypad, then the column operation, play their answers by themselves.
  await expect(card.locator('.answer.right')).toHaveText('13');
  await expect(hint).toContainText('Voilà !');
  await onward();
  await expect(hint).toContainText('7 + 8 = 15');
  await expect(hint).toContainText('J’écris 5, je retiens 1.');
  await expect(hint).toContainText('Voilà !', { timeout: 20_000 });
  // In the order they were written, from the units.
  await expect(card.locator('.box.digit.right')).toHaveText(['5', '8']);
  await onward();

  // With Plume: the guided column, the child writing.
  await expect(hint).toContainText('6 + 7 = 13');
  await page.keyboard.type('318');
  await expect(hint).toContainText('Bravo !');
  await expectSlateLayout(page);
  await onward();

  // Two exercises of the notion: a mistake shows the hint, as on the trail.
  for (let i = 0; i < 2; i++) {
    await expect(card.locator('.column-operation')).toBeVisible();
    const { input, answer } = await shownAddition(page);
    if (i === 0) {
      const [wrong] = driver(input).wrongs(input, answer);
      await driver(input).answer(page, input, wrong);
      await expect(hint).toContainText('Presque !');
    }
    await driver(input).answer(page, input, answer);
    await expect(hint).toContainText('Bravo !');
    await onward();
  }

  // The Carnet opens on its new page; nothing was counted nor paid.
  const notebook = page.locator('#notebook');
  await expect(notebook).toBeVisible();
  await expect(notebook.getByRole('button', { name: /Essai d’astuce/ })).toContainText(
    'Nouvelle page',
  );
  const now = await game(page);
  expect([now.leaves, now.seeds, now.stone]).toEqual([0, 0, 0]);
  await notebook.getByRole('button', { name: 'Fermer' }).click();
  await expect(notebook).toHaveCount(0);

  // The page is kept: from the Carnet, the astuce plays again.
  await page.goto('./?name=Zébulon&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  await page.locator('#notebook-button').click();
  const pageButton = notebook.getByRole('button', { name: /Essai d’astuce/ });
  await expect(pageButton).not.toContainText('Nouvelle page');
  await pageButton.click();
  await expect(heading).toHaveText('Essai d’astuce');
  // Opened from the Carnet, it closes before its end: back to the Carnet, nothing new (#203).
  await onward();
  await card.getByRole('button', { name: 'Fermer' }).click();
  await expect(card).toHaveCount(0);
  await expect(pageButton).toBeVisible();
  await expect(pageButton).not.toContainText('Nouvelle page');
  // The probe is written after the DOM: wait for it.
  await expect.poll(async () => (await game(page)).phase).toBe('notebook');
  expect(errors).toEqual([]);
});

/** « Passer par la dizaine » (#230): a subtraction done upside down, named with the astuce's words. */
test('passer par la dizaine : un essai à l’envers, puis juste', async ({ page }) => {
  await page.goto(
    './?lesson=mental-math.subtract/par-la-dizaine&name=Zébulon&seed=3&stage=0&quality=low',
  );
  await page.evaluate(() => window.__numebois!.ready);
  const card = page.locator('#question');
  const hint = card.locator('.hint');
  for (const step of [0, 1, 2]) {
    if (step === 2) await expect(hint).toContainText('Voilà !', { timeout: 30_000 });
    await card.getByRole('button', { name: 'Suivant' }).click();
    await expect.poll(async () => (await game(page)).lesson?.step).toBe(step + 1);
  }
  await expect(card.locator('.jumps .box.asked')).toHaveText('?');
  const { exercise } = (await game(page)).lesson!;
  // 6 − 3 instead of 3 − 6: 43.
  await driver(exercise!.input).answer(page, exercise!.input, '43');
  await expect(hint).toContainText('à l’envers');
  await expect(hint).toContainText('Descends d’abord jusqu’à 40, puis enlève le reste.');
  await driver(exercise!.input).answer(page, exercise!.input, '37');
  await expect(hint).toContainText('Bravo !');
});
