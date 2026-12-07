import { FOOD, POOL } from '../config.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function createFood({ rng = Math.random } = {}) {
  let nextId = 0;
  let pellets = [];

  return {
    list() {
      return pellets.filter((p) => !p.eaten);
    },

    // Pellets already on the water; the only ones koi can reach.
    floating() {
      return pellets.filter((p) => !p.eaten && p.altitude <= 0);
    },

    scatter(x, z) {
      for (let i = 0; i < FOOD.perScatter; i++) {
        const radius = Math.sqrt(rng()) * FOOD.spread;
        const theta = rng() * Math.PI * 2;
        pellets.push({
          id: nextId++,
          x: clamp(x + Math.cos(theta) * radius, -FOOD.boundsX, FOOD.boundsX),
          z: clamp(z + Math.sin(theta) * radius, -FOOD.boundsZ, FOOD.boundsZ),
          // Staggered heights so the handful patters in instead of landing at once
          altitude: FOOD.dropHeight * (0.6 + rng() * 0.6),
          fallSpeed: 0,
          age: 0,
          size: 0.008 + rng() * 0.0025,
          eaten: false,
        });
      }
      pellets = pellets.slice(-FOOD.maxCount);
    },

    step(dt) {
      const landed = [];
      if (!(dt > 0) || pellets.length === 0) return landed;
      for (const p of pellets) {
        if (p.altitude > 0) {
          p.fallSpeed += FOOD.gravity * dt;
          p.altitude = Math.max(0, p.altitude - p.fallSpeed * dt);
          if (p.altitude === 0) {
            landed.push({
              id: p.id,
              x: p.x,
              z: p.z,
              u: p.x / (2 * POOL.halfExtent) + 0.5,
              v: p.z / (2 * POOL.halfExtent) + 0.5,
              radius: 0.009,
              strength: -0.012,
            });
          }
        } else {
          p.age += dt;
        }
      }
      pellets = pellets.filter((p) => !p.eaten && p.age < FOOD.lifetime);
      return landed;
    },
  };
}
