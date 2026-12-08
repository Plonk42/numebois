import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { loadSave, startTrail } from './helpers';

/** A real finger: down and up at once, without moving. */
async function tap(cdp: CDPSession, x: number, y: number) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const touches = (page: Page) => page.evaluate(() => window.__numebois!.touches());

/** Five quick touches, sent at once: awaited one by one, each waits for a frame of the software renderer. */
async function rapid(cdp: CDPSession, x: number, y: number) {
  const sent: Promise<unknown>[] = [];
  for (let i = 0; i < 5; i++) {
    sent.push(
      cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }),
      cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
    );
  }
  await Promise.all(sent);
}

/** Where the doe shows, read and touched at once: she walks. */
async function tapDoe(page: Page, cdp: CDPSession) {
  const animals = await page.evaluate(() => window.__numebois!.animals());
  const doe = animals.find((animal) => animal.name === 'Deer')!;
  await tap(cdp, doe.x, doe.y);
}

test('toucher le paysage : animaux et arbres réagissent pendant la promenade, jamais pendant une question', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?seed=3&name=');
  await page.evaluate(() => window.__numebois!.ready);
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-24T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'short',
    painting: {
      biome: 'clearing',
      seed: 3,
      stage: 5,
      season: 'summer',
      seasons: ['summer'],
      night: 'none',
      elements: [0, 1, 2, 3, 4, 5, 6].map((slot) => ({ slot, day: 1 })),
      animals: ['Deer', 'Fox'],
    },
    progress: [],
    facts: [],
    history: [],
  });
  const cdp = await page.context().newCDPSession(page);
  await expect(page.locator('#walk')).toBeVisible();
  await expect
    .poll(async () => (await page.evaluate(() => window.__numebois!.view())).active)
    .toBe(true);

  // On the walk: the doe jumps and gallops, once at a time; a tree of the child sways.
  await tapDoe(page, cdp);
  await expect.poll(() => touches(page)).toEqual([{ kind: 'animal', name: 'Deer' }]);
  await tapDoe(page, cdp);
  // The child's element furthest from the animals.
  const { slots, animals } = await page.evaluate(() => ({
    slots: [0, 1, 2, 3, 4, 5, 6].map((slot) => window.__numebois!.slot(slot)!),
    animals: window.__numebois!.animals(),
  }));
  const room = (p: { x: number; y: number }) =>
    Math.min(...animals.map((a) => Math.hypot(a.x - p.x, a.y - p.y)));
  // Clear of the bars at the top and of the trail at the bottom.
  const slot = slots
    .filter((p) => p.y > 140 && p.y < 560 && p.x > 120 && p.x < 1160)
    .reduce((best, p) => (room(p) > room(best) ? p : best));
  await tap(cdp, slot.x, slot.y);
  await expect
    .poll(() => touches(page))
    .toEqual([{ kind: 'animal', name: 'Deer' }, { kind: 'plant' }]);
  // A finger sliding from the fox moves the view: she does not react.
  const fox = (await page.evaluate(() => window.__numebois!.animals())).find(
    (animal) => animal.name === 'Fox',
  )!;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: fox.x, y: fox.y }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: fox.x - 60, y: fox.y - 30 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  expect(await touches(page)).toHaveLength(2);

  // During a question, touching the landscape does nothing.
  await startTrail(page);
  await expect
    .poll(async () => (await page.evaluate(() => window.__numebois!.view())).active)
    .toBe(false);
  // The fox never reacted, and the tree is long still.
  const still = (await page.evaluate(() => window.__numebois!.animals())).find(
    (animal) => animal.name === 'Fox',
  )!;
  await tap(cdp, still.x, still.y);
  await tap(cdp, slot.x, slot.y);
  await tap(cdp, 40, 400);
  await page.waitForTimeout(300);
  expect(await touches(page)).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('la nuit, les animaux dorment sauf le loup ; touchée, la biche se lève ; le jour les réveille (#119)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?seed=3&name=');
  await page.evaluate(() => window.__numebois!.ready);
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-24T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'short',
    painting: {
      biome: 'clearing',
      seed: 3,
      stage: 5,
      season: 'summer',
      seasons: ['summer'],
      night: 'shown',
      elements: [0, 1, 2, 3, 4, 5, 6].map((slot) => ({ slot, day: 1 })),
      animals: ['Deer', 'Fox', 'Wolf'],
    },
    progress: [],
    facts: [],
    history: [],
  });
  const cdp = await page.context().newCDPSession(page);
  const sleepers = async () =>
    (await page.evaluate(() => window.__numebois!.animals())).map((a) => `${a.name}:${a.asleep}`);
  await expect(page.locator('#walk')).toBeVisible();
  expect(await sleepers()).toEqual(['Deer:true', 'Fox:true', 'Wolf:false']);

  // Touched, the doe gets up; she lies down again in the scene's time (scene.test.ts).
  await tapDoe(page, cdp);
  await expect.poll(() => touches(page)).toEqual([{ kind: 'animal', name: 'Deer' }]);
  await expect.poll(sleepers).toEqual(['Deer:false', 'Fox:true', 'Wolf:false']);

  // The day back from the bar: everyone is awake; the night again, asleep.
  const picker = page.locator('#seasons');
  const summer = picker.getByRole('button', { name: 'L’été' });
  const moon = picker.getByRole('button', { name: 'La nuit' });
  await summer.click();
  await expect(summer).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(sleepers).toEqual(['Deer:false', 'Fox:false', 'Wolf:false']);
  await moon.click();
  await expect(moon).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(sleepers).toEqual(['Deer:true', 'Fox:true', 'Wolf:false']);
  expect(errors).toEqual([]);
});

test('secrets du paysage : la biche fusée, l’arbre qui perd tout au quatrième appui, un à la fois, jamais pendant une question (#172)', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?seed=3&name=');
  await page.evaluate(() => window.__numebois!.ready);
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-24T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'short',
    painting: {
      biome: 'clearing',
      seed: 3,
      stage: 5,
      season: 'summer',
      seasons: ['summer'],
      night: 'none',
      elements: [0, 1, 2, 3, 4, 5, 6].map((slot) => ({ slot, day: 1 })),
      animals: ['Deer', 'Fox'],
    },
    progress: [],
    facts: [],
    history: [],
  });
  const cdp = await page.context().newCDPSession(page);
  await expect(page.locator('#walk')).toBeVisible();
  await expect
    .poll(async () => (await page.evaluate(() => window.__numebois!.view())).active)
    .toBe(true);
  const find = async (name: string) =>
    (await page.evaluate(() => window.__numebois!.animals())).find((a) => a.name === name)!;

  // Five quick touches on the doe: she jumps, then shoots up like a rocket.
  const doe = await find('Deer');
  // Her highest point on the screen, watched in the page: a poll could miss it under load.
  await page.evaluate(() => {
    const probe = window.__numebois!;
    const watched = globalThis as unknown as { rise: number };
    const start = probe.animals().find((a) => a.name === 'Deer')!.y;
    watched.rise = 0;
    setInterval(() => {
      const now = probe.animals().find((a) => a.name === 'Deer')!.y;
      watched.rise = Math.max(watched.rise, start - now);
    }, 16);
  });
  await rapid(cdp, doe.x, doe.y);
  await expect
    .poll(() => touches(page))
    .toEqual([
      { kind: 'animal', name: 'Deer' },
      { kind: 'rocket', name: 'Deer' },
    ]);
  // One rocket at a time: the fox only jumps.
  const fox = await find('Fox');
  await rapid(cdp, fox.x, fox.y);
  await expect.poll(async () => (await touches(page)).length).toBe(3);
  expect((await touches(page)).at(-1)).toEqual({ kind: 'animal', name: 'Fox' });
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as { rise: number }).rise))
    .toBeGreaterThan(100);

  // The child's trees, clear of the bars at the top and of the trail at the bottom.
  const trees: { x: number; y: number }[] = [];
  for (const slot of [0, 1, 2, 3, 4, 5, 6]) {
    const { point, kind } = await page.evaluate(
      (n) => ({ point: window.__numebois!.slot(n)!, kind: window.__numebois!.slotKind(n) }),
      slot,
    );
    if (kind === 'tree' && point.y > 140 && point.y < 560 && point.x > 120 && point.x < 1160) {
      trees.push(point);
    }
  }
  expect(trees.length).toBeGreaterThanOrEqual(2);
  const [tired, other] = trees;
  const since = async (start: number) => (await touches(page)).slice(start);

  // Touched at any pace, a tree sways harder and harder; the fourth time, it loses everything.
  let start = (await touches(page)).length;
  for (let i = 0; i < 4; i++) await tap(cdp, tired.x, tired.y);
  await expect
    .poll(() => since(start))
    .toEqual([{ kind: 'plant' }, { kind: 'plant' }, { kind: 'plant' }, { kind: 'bare' }]);
  // Touched again while bare, nothing.
  start = (await touches(page)).length;
  await rapid(cdp, tired.x, tired.y);
  await page.waitForTimeout(300);
  expect(await since(start)).toEqual([]);
  // Another tree, right after: it only sways, a minute must pass.
  for (let i = 0; i < 4; i++) await tap(cdp, other.x, other.y);
  await expect.poll(async () => (await since(start)).length).toBeGreaterThanOrEqual(3);
  expect(await since(start)).not.toContainEqual({ kind: 'bare' });
  const count = (await touches(page)).length;

  // During a question, quick touches do nothing either.
  await startTrail(page);
  await expect
    .poll(async () => (await page.evaluate(() => window.__numebois!.view())).active)
    .toBe(false);
  const still = await find('Fox');
  await rapid(cdp, still.x, still.y);
  await rapid(cdp, other.x, other.y);
  await page.waitForTimeout(300);
  expect(await touches(page)).toHaveLength(count);
  expect(errors).toEqual([]);
});

test('secrets du paysage : la nuit, un appui sur la reine des lucioles, elles écrivent le prénom, jamais pendant une question (#172)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?seed=3&name=Zébulon');
  await page.evaluate(() => window.__numebois!.ready);
  await loadSave(page, {
    version: 6,
    savedAt: '2026-11-24T10:00:00.000Z',
    leaves: 0,
    seeds: 0,
    trailLength: 'short',
    painting: {
      biome: 'clearing',
      seed: 3,
      stage: 5,
      season: 'summer',
      seasons: ['summer'],
      night: 'shown',
      elements: [0, 1, 2, 3, 4, 5, 6].map((slot) => ({ slot, day: 1 })),
      animals: ['Deer'],
      rares: ['fireflies'],
    },
    progress: [],
    facts: [],
    history: [],
  });
  const cdp = await page.context().newCDPSession(page);
  await expect(page.locator('#walk')).toBeVisible();
  await expect
    .poll(async () => (await page.evaluate(() => window.__numebois!.view())).active)
    .toBe(true);

  // The sky, left of the clearing: nothing there, even touched quickly.
  await rapid(cdp, 100, 260);
  await page.waitForTimeout(300);
  expect(await touches(page)).toEqual([]);
  // Their queen, read and touched at once: she flies. Again while they write, nothing; the
  // doe still gets up.
  const tapQueen = async () => {
    const queen = (await page.evaluate(() => window.__numebois!.queen()))!;
    await tap(cdp, queen.x, queen.y);
  };
  await tapQueen();
  await tapQueen();
  await tapDoe(page, cdp);
  await expect
    .poll(() => touches(page))
    .toEqual([
      { kind: 'write', text: 'Zébulon' },
      { kind: 'animal', name: 'Deer' },
    ]);

  // During a question, the sky does nothing.
  await startTrail(page);
  await expect
    .poll(async () => (await page.evaluate(() => window.__numebois!.view())).active)
    .toBe(false);
  await rapid(cdp, 100, 260);
  await page.waitForTimeout(300);
  expect(await touches(page)).toHaveLength(2);
  expect(errors).toEqual([]);
});
