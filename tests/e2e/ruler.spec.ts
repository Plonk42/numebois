import { expect, test, type Page } from '@playwright/test';
import type { ExerciseInput } from '../../src/core/types';
import { current, driver, expectSlateLayout } from './helpers';

/** Where a point of the sheet (millimetres) is on the screen. */
async function onScreen(page: Page, x: number, y: number) {
  return page.locator('#question .sheet').evaluate(
    (svg, [px, py]) => {
      const point = new DOMPoint(px, py).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
      return { x: point.x, y: point.y };
    },
    [x, y],
  );
}

/** The finger slides from one point of the sheet to another, a little at a time. */
async function slide(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const a = await onScreen(page, from.x, from.y);
  const b = await onScreen(page, to.x, to.y);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(a.x + ((b.x - a.x) * i) / 8, a.y + ((b.y - a.y) * i) / 8);
  }
  await page.mouse.up();
}

/** The ruler as the sheet shows it: its 0 and its angle. */
async function rulerPose(page: Page) {
  const [x, y, angle] = (await page.locator('#question .sheet').getAttribute('data-ruler'))!
    .split(',')
    .map(Number);
  return { x, y, angle };
}

const bearing = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.round(((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) * 100) / 100;

test('mesurer à la règle : glisser son 0 sur le bout du segment, lire, écrire', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./?practice=measures.measure&level=0&seed=3&stage=0&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  const exercise = await current(page);
  const input = exercise.input as Extract<ExerciseInput, { kind: 'ruler' }>;
  await expectSlateLayout(page);
  const [{ from }] = input.lines;
  // Taken in the middle of its body, the ruler is dropped near the start: it stays there (#213).
  const grip = { x: input.ruler.x + 40, y: input.ruler.y + 12 };
  await slide(page, grip, { x: from.x + 40 + 1.5, y: from.y + 12 + 1 });
  let pose = await rulerPose(page);
  expect(pose.x).toBeCloseTo(from.x + 1.5, 0);
  expect(pose.y).toBeCloseTo(from.y + 1, 0);
  // Slid again, its 0 laid on the start.
  await slide(page, { x: from.x + 41.5, y: from.y + 13 }, { x: from.x + 40, y: from.y + 12 });
  pose = await rulerPose(page);
  expect(Math.hypot(pose.x - from.x, pose.y - from.y)).toBeLessThan(0.3);
  // The segment over the body of the ruler, under its graduations: it shows whole.
  const layers = await page
    .locator('#question .sheet > *')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('class')));
  expect(layers.indexOf('segment')).toBeGreaterThan(layers.indexOf('ruler'));
  expect(layers.lastIndexOf('ruler')).toBeGreaterThan(layers.indexOf('segment'));
  await test.info().attach('règle', { body: await page.screenshot(), contentType: 'image/png' });
  await driver(input).answer(page, input, exercise.answer);
  await expect(page.locator('#question .praise')).toBeVisible();
  expect(errors).toEqual([]);
});

test('mesurer à la règle : la règle bien posée, les cm mal lus, Plume parle des cm (#167)', async ({
  page,
}) => {
  await page.goto('./?practice=measures.measure&level=1&seed=3&stage=0&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  let exercise = await current(page);
  while (exercise.level < 1) {
    await driver(exercise.input).answer(page, exercise.input, exercise.answer);
    await expect(page.locator('#question .praise')).toBeVisible();
    exercise = await current(page);
  }
  const input = exercise.input as Extract<ExerciseInput, { kind: 'ruler' }>;
  const [{ from }] = input.lines;
  await slide(
    page,
    { x: input.ruler.x + 40, y: input.ruler.y + 12 },
    { x: from.x + 40, y: from.y + 12 },
  );
  const pose = await rulerPose(page);
  expect(Math.hypot(pose.x - from.x, pose.y - from.y)).toBeLessThan(0.3);
  // 105 mm read as 15: the millimetres right, the centimetres misread.
  const length = Number(exercise.answer);
  const misread = 10 * (Math.floor(length / 10) - 1) + (length % 10);
  await driver(input).answer(page, input, String(misread));
  const hint = page.locator('#question .hint');
  await expect(hint).toContainText('Les petits traits sont bons');
  await expect(hint).not.toContainText('Glisse');
  await expectSlateLayout(page);
  await test.info().attach('indice', { body: await page.screenshot(), contentType: 'image/png' });
});

test('mesurer à la règle : deux doigts la tournent autour de son 0, son bord se pose sur le segment (#214)', async ({
  page,
}) => {
  await page.goto('./?practice=measures.measure&level=3&seed=3&stage=0&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  let exercise = await current(page);
  while (exercise.level < 3) {
    await driver(exercise.input).answer(page, exercise.input, exercise.answer);
    await expect(page.locator('#question .praise')).toBeVisible();
    exercise = await current(page);
  }
  const input = exercise.input as Extract<ExerciseInput, { kind: 'ruler' }>;
  const [{ from, to }] = input.lines;
  await slide(
    page,
    { x: input.ruler.x + 40, y: input.ruler.y + 12 },
    { x: from.x + 40, y: from.y + 12 },
  );
  const laid = await rulerPose(page);
  // Two fingers on the body, turned together 2° past the segment: the edge goes onto it.
  const a = await onScreen(page, laid.x + 30, laid.y + 8);
  const b = await onScreen(page, laid.x + 80, laid.y + 8);
  const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const half = (b.x - a.x) / 2;
  const turn = ((bearing(from, to) + 2) * Math.PI) / 180;
  const fingers = (t: number) => [
    { x: centre.x - half * Math.cos(turn * t), y: centre.y - half * Math.sin(turn * t), id: 0 },
    { x: centre.x + half * Math.cos(turn * t), y: centre.y + half * Math.sin(turn * t), id: 1 },
  ];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(0) });
  for (let s = 1; s <= 8; s++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(s / 8) });
  }
  await expect.poll(() => rulerPose(page)).toEqual({ ...laid, angle: bearing(from, to) });
  // One finger up, the other slides on: the ruler stays where it was laid.
  const [first, last] = fingers(1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [first] });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...last, x: last.x + 40, y: last.y + 20 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(await rulerPose(page)).toEqual({ ...laid, angle: bearing(from, to) });
  await test.info().attach('tournée', { body: await page.screenshot(), contentType: 'image/png' });
  await driver(input).answer(page, input, exercise.answer);
  await expect(page.locator('#question .praise')).toBeVisible();
});

test('tracer à la règle : un segment tiré du point au doigt', async ({ page }) => {
  await page.goto('./?practice=measures.draw&level=0&seed=3&stage=0&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  const exercise = await current(page);
  const input = exercise.input as Extract<ExerciseInput, { kind: 'draw' }>;
  const length = Number(exercise.answer);
  const sheet = page.locator('#question .sheet.draw');
  await slide(page, input.start, { x: input.start.x + length, y: input.start.y });
  await expect(sheet).toHaveAttribute('data-length', String(length));
  await page.locator('#question .submit').click();
  await expect(page.locator('#question .praise')).toBeVisible();
  await expect(sheet.locator('.drawn.right')).toHaveCount(1);
});

test('lire la balance : un trait toutes les 50 g, un nombre toutes les 100 g', async ({ page }) => {
  await page.goto('./?practice=measures.read-gauge&level=3&seed=3&stage=0&quality=low');
  await page.evaluate(() => window.__numebois!.ready);
  let exercise = await current(page);
  while (exercise.level < 3) {
    await driver(exercise.input).answer(page, exercise.input, exercise.answer);
    await expect(page.locator('#question .praise')).toBeVisible();
    exercise = await current(page);
  }
  const scale = page.locator('#question .gauge.scale');
  await expect(scale.locator('.tick')).toHaveCount(1000 / 50 + 1);
  await expect(scale.locator('.tick.major')).toHaveCount(1000 / 100 + 1);
  await expect(scale.locator('.needle')).toBeVisible();
  await expectSlateLayout(page);
  const [wrong] = driver(exercise.input).wrongs(exercise.input, exercise.answer);
  await driver(exercise.input).answer(page, exercise.input, wrong);
  await expect(page.locator('#question .hint')).toContainText('chaque trait vaut 50 g');
  await driver(exercise.input).answer(page, exercise.input, exercise.answer);
  await expect(page.locator('#question .praise')).toBeVisible();
});
