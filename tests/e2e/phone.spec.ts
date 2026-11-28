import { expect, test } from '@playwright/test';
import { loadSave } from './helpers';

// A phone in landscape (Pixel 6a): the tablet layout, zoomed out whole by index.html.
test.use({
  viewport: { width: 864, height: 411 },
  screen: { width: 915, height: 412 },
  deviceScaleFactor: 2.625,
  isMobile: true,
  hasTouch: true,
});

const layout = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const box = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    return {
      zoom: Number(document.documentElement.style.zoom),
      reserve: box('#reserve'),
      trail: box('#trail'),
    };
  });

test('téléphone : la page entière réduite, en plein écran aussi, et un appui vise toujours juste', async ({
  page,
}) => {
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
      animals: ['Deer'],
    },
    progress: [],
    facts: [],
    history: [],
  });
  await expect(page.locator('#walk')).toBeVisible();
  const before = await layout(page);
  expect(before.zoom).toBeCloseTo(411 / 800, 3);
  expect(before.trail.bottom).toBeLessThanOrEqual(411);
  expect(before.trail.right - before.trail.left).toBeLessThan(864 / 2);

  // Chrome sets the page scale to 1 in fullscreen (installed app): the zoom keeps the layout.
  await page.evaluate(() => document.documentElement.requestFullscreen());
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  expect(await layout(page)).toEqual(before);

  // The doe, where she shows on the screen: her place in the page, zoomed.
  await expect
    .poll(async () => (await page.evaluate(() => window.__numebois!.view())).active)
    .toBe(true);
  const cdp = await page.context().newCDPSession(page);
  const doe = await page.evaluate(() => {
    const zoom = Number(document.documentElement.style.zoom);
    const deer = window.__numebois!.animals().find((animal) => animal.name === 'Deer')!;
    return { x: deer.x * zoom, y: deer.y * zoom };
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [doe] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect
    .poll(() => page.evaluate(() => window.__numebois!.touches()))
    .toEqual([{ kind: 'animal', name: 'Deer' }]);
});
