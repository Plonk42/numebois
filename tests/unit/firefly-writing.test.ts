import { describe, expect, it } from 'vitest';
import {
  assignWriters,
  heartDots,
  MAX_PITCH,
  textDots,
  writingDots,
  WRITERS_SHARE,
  type Dot,
} from '../../src/scene/render/firefly-writing';

const VIEW = { width: 1280, height: 800, x: 640, y: 300, top: 70, bottom: 496 };
const bounds = (dots: readonly Dot[]) => ({
  left: Math.min(...dots.map((d) => d.x)),
  right: Math.max(...dots.map((d) => d.x)),
  top: Math.min(...dots.map((d) => d.y)),
  bottom: Math.max(...dots.map((d) => d.y)),
});

describe('the fireflies write the first name (#172)', () => {
  it('write the name in capitals, left to right, with its accents', () => {
    const dots = textDots('Zébulon');
    // Seven capitals 5 dots wide, a free column between two.
    expect(bounds(dots)).toEqual({ left: 0, right: 40, top: -3, bottom: 6 });
    // The acute accent stands over the É, the second letter.
    const accent = dots.filter((d) => d.y < 0);
    expect(accent).toHaveLength(2);
    for (const d of accent) {
      expect(d.x).toBeGreaterThanOrEqual(6);
      expect(d.x).toBeLessThan(11);
    }
    // The cedilla hangs under the Ç.
    expect(bounds(textDots('Çà')).bottom).toBe(8);
    // A ligature, two letters.
    expect(bounds(textDots('Œ')).right).toBe(10);
  });

  it('put a long name on two lines at its hyphen, a heart without a name', () => {
    const dots = textDots('Marie-Charlotte');
    expect(bounds(dots).bottom).toBeGreaterThanOrEqual(11);
    // « MARIE- » then « CHARLOTTE »: the second line is the wider one.
    const first = dots.filter((d) => d.y < 9);
    const second = dots.filter((d) => d.y >= 9);
    const width = (line: Dot[]) => bounds(line).right - bounds(line).left;
    expect(width(second)).toBeGreaterThan(width(first));
    // Without a break, one line however long.
    expect(bounds(textDots('Abcdefghijklmnopqrst')).bottom).toBe(6);
    expect(textDots('')).toEqual([]);
    expect(writingDots('', VIEW).dots).toHaveLength(heartDots().length);
    expect(writingDots('李', VIEW).dots).toHaveLength(heartDots().length);
  });

  it('write as large as fits around the touch, whole on the screen, clear of the bars and the trail', () => {
    const { dots, pitch } = writingDots('Zébulon', VIEW);
    expect(pitch).toBe(MAX_PITCH);
    const box = bounds(dots);
    expect((box.left + box.right) / 2).toBeCloseTo(640);
    expect((box.top + box.bottom) / 2).toBeCloseTo(300);
    // Touched at a corner: moved in only as far as needed.
    for (const [x, y] of [
      [10, 10],
      [1270, 790],
      [40, 600],
    ]) {
      const moved = bounds(writingDots('Zébulon', { ...VIEW, x, y }).dots);
      expect(moved.left).toBeGreaterThanOrEqual(90 - 1e-6);
      expect(moved.right).toBeLessThanOrEqual(1190 + 1e-6);
      expect(moved.top).toBeGreaterThanOrEqual(70);
      expect(moved.bottom).toBeLessThanOrEqual(496);
    }
    // The longest name still fits, smaller.
    const long = writingDots('Abcdefghijklmnopqrst', VIEW);
    expect(long.pitch).toBeLessThan(MAX_PITCH);
    expect(long.pitch).toBeGreaterThan(8);
    expect(bounds(long.dots).right - bounds(long.dots).left).toBeCloseTo(1100);
  });

  it('send half the fireflies at most, the nearest ones first, left to right; new ones for the rest', () => {
    const dots = writingDots('Zébulon', VIEW).dots;
    const fireflies = Array.from({ length: 54 }, (_, i) => ({
      x: (i * 97) % 1280,
      y: 200 + ((i * 53) % 500),
    }));
    const { writers, extras } = assignWriters(fireflies, dots);
    expect(writers).toHaveLength(54 * WRITERS_SHARE);
    expect(extras).toHaveLength(dots.length - 54 * WRITERS_SHARE);
    const reached = [...writers.map((w) => w.dot), ...extras.map((e) => e.dot)];
    expect(new Set(reached).size).toBe(dots.length);
    expect(new Set(writers.map((w) => w.firefly)).size).toBe(writers.length);
    // In order from left to right: their paths hardly cross.
    for (let i = 1; i < writers.length; i++) {
      const [a, b] = [writers[i - 1], writers[i]];
      expect(fireflies[b.firefly].x).toBeGreaterThanOrEqual(fireflies[a.firefly].x);
      expect(dots[b.dot].x).toBeGreaterThanOrEqual(dots[a.dot].x);
    }
    for (const e of extras) expect(e.near).toBeGreaterThanOrEqual(0);

    // More fireflies than dots: those nearest to the text, no new one.
    const heart = writingDots('', VIEW).dots;
    const many = assignWriters(fireflies, heart);
    expect(many.extras).toEqual([]);
    expect(many.writers).toHaveLength(heart.length);
    const far = (i: number) => Math.hypot(fireflies[i].x - 640, fireflies[i].y - 300);
    const chosen = new Set(many.writers.map((w) => w.firefly));
    const nearest = Math.max(...[...chosen].map(far));
    for (let i = 0; i < fireflies.length; i++) {
      if (!chosen.has(i)) expect(far(i)).toBeGreaterThanOrEqual(nearest - 40);
    }
    expect(assignWriters([], heart)).toEqual({ writers: [], extras: [] });
  });
});
