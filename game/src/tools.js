// tools.js — what each toolbar tool does when the player clicks the yard.
// Placement is pure geometry on the world: given a point, build the part
// there. The DOM layer (input.js) only translates a mouse event into a
// point and a tool id, then calls here.

import { WORLD_HEIGHT } from './world.js';

export const TOOL_IDS = ['beam', 'plank', 'ball', 'wheel', 'rope', 'orb', 'crate', 'bomb', 'erase'];

export const TOOL_KEYS = {
  1: 'beam',
  2: 'plank',
  3: 'ball',
  4: 'wheel',
  5: 'rope',
  6: 'orb',
  7: 'crate',
  b: 'bomb',
  B: 'bomb',
  e: 'erase',
  E: 'erase',
};

const TOOLBAR_TOP = WORLD_HEIGHT - 92;

export function pointIsInToolbar(x, y) {
  return y >= TOOLBAR_TOP;
}

export function toolAtToolbar(x) {
  // Toolbar slots are 100 wide with 6 gaps, starting at x = 14.
  const slot = Math.floor((x - 14) / 106);
  if (slot < 0 || slot >= TOOL_IDS.length) return null;
  if (x < 14 + slot * 106 || x > 14 + slot * 106 + 100) return null;
  return TOOL_IDS[slot];
}

export function applyTool(world, toolId, x, y, angle = 0) {
  // Returns true when the click did something in the yard.
  if (pointIsInToolbar(x, y)) return false;
  if (y < 60) return false; // keep the top bar clear of parts
  switch (toolId) {
    case 'beam':
      world.buildBeam(x, y, angle);
      return true;
    case 'plank':
      world.buildPlank(x, y, angle);
      return true;
    case 'ball':
      world.buildBall(x, y);
      return true;
    case 'wheel':
      world.buildWheel(x, y);
      return true;
    case 'rope':
      world.buildRope(x, y);
      return true;
    case 'orb': {
      // Only one golden orb at a time: placing a new one removes the old.
      for (const p of [...world.physics.particles]) {
        if (p.kind === 'orb') world.physics.removeParticle(p);
      }
      world.buildOrb(x, y);
      return true;
    }
    case 'crate':
      world.buildCrate(x, y);
      return true;
    case 'bomb':
      world.detonate(x, y);
      return true;
    case 'erase': {
      let best = null;
      let bestD = 48;
      for (const p of world.physics.particles) {
        if (p.fixed) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        world.physics.removeParticle(best);
        return true;
      }
      return false;
    }
    default:
      return false;
  }
}

export function cycleGravity(world) {
  // Moon, Earth, Jupiter — three feels for the same yard.
  const levels = [0.2, 0.55, 1.1];
  const current = levels.indexOf(world.physics.gravity);
  const next = levels[(current + 1) % levels.length];
  world.physics.gravity = next;
  const names = { 0.2: 'Moon gravity', 0.55: 'Earth gravity', 1.1: 'Jupiter gravity' };
  world.announce(names[next], 120);
}

export function cycleWind(world) {
  // Calm, breeze left, breeze right.
  const levels = [0, -0.9, 0.9];
  const current = levels.indexOf(world.physics.wind);
  const next = levels[(current + 1) % levels.length];
  world.physics.wind = next;
  const names = { 0: 'Wind calm', '-0.9': 'Wind blowing left', 0.9: 'Wind blowing right' };
  world.announce(names[String(next)], 120);
}
