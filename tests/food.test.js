import { describe, expect, it } from 'vitest';
import { FOOD } from '../src/config.js';
import { createFood } from '../src/sim/food.js';
import { createKoi } from '../src/sim/koi.js';

function seededRng(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

describe('createFood', () => {
  it('sprinkles pellets from above that land once, float, then dissolve', () => {
    const food = createFood({ rng: seededRng() });
    food.scatter(0.2, -0.1);
    expect(food.list()).toHaveLength(FOOD.perScatter);
    expect(food.floating()).toHaveLength(0);
    for (const p of food.list()) expect(p.altitude).toBeGreaterThan(0);

    const landed = [];
    for (let i = 0; i < 90; i++) landed.push(...food.step(1 / 60));
    expect(landed).toHaveLength(FOOD.perScatter);
    expect(food.floating()).toHaveLength(FOOD.perScatter);
    expect(landed[0].u).toBeCloseTo(landed[0].x / 6 + 0.5);

    for (let i = 0; i < (FOOD.lifetime + 1) * 20; i++) food.step(0.05);
    expect(food.list()).toHaveLength(0);
  });

  it('keeps pellets where koi can reach them and caps the total', () => {
    const food = createFood({ rng: seededRng(3) });
    for (let i = 0; i < 10; i++) food.scatter(5, -5);
    expect(food.list()).toHaveLength(FOOD.maxCount);
    for (const p of food.list()) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(FOOD.boundsX);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(FOOD.boundsZ);
    }
  });
});

describe('koi feeding', () => {
  it('crowds the school around the food, rises, and eats it', () => {
    const koi = createKoi();
    const food = createFood({ rng: seededRng(11) });
    food.scatter(0, 0);

    const meanDist = () => {
      const list = koi.list();
      return list.reduce((sum, f) => sum + Math.hypot(f.x, f.z), 0) / list.length;
    };
    const meanDepth = () => koi.list().reduce((sum, f) => sum + f.y, 0) / koi.list().length;
    const startDist = meanDist();
    const startDepth = meanDepth();
    let eaten = 0;
    let closest = startDist;
    let highest = startDepth;
    for (let i = 0; i < 60 * 14; i++) {
      food.step(1 / 60);
      koi.step(1 / 60, food.floating(), () => { eaten += 1; });
      closest = Math.min(closest, meanDist());
      highest = Math.max(highest, meanDepth());
    }
    expect(closest).toBeLessThan(startDist * 0.5);
    expect(highest).toBeGreaterThan(startDepth + 0.03);
    expect(eaten).toBeGreaterThanOrEqual(FOOD.perScatter - 2);
    expect(food.floating().length).toBe(FOOD.perScatter - eaten);
  });
});
