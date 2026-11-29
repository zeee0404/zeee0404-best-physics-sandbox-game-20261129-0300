// physics.js — the verlet particle engine behind Rubble Yard.
// A particle is a point with a previous position (that is how velocity is
// stored), a radius for collision, and a mass. A link is a distance
// constraint between two particles: beams, planks and ropes are all built
// from particles held together by links. Nothing in this file touches the
// DOM, so the same code runs in the browser and in the screenshot renderer.

export function makeRng(seed) {
  // mulberry32: small, fast, deterministic — the same seed always rebuilds
  // the same scene, which is what the screenshot presets rely on.
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export class Particle {
  constructor(x, y, radius, mass, options = {}) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.r = radius;
    this.mass = mass;
    this.invMass = mass > 0 ? 1 / mass : 0;
    this.fixed = Boolean(options.fixed);
    this.color = options.color || '#888888';
    this.kind = options.kind || 'dot';
    this.label = options.label || '';
    this.dead = false;
    this.trail = [];
  }

  kick(dx, dy) {
    // Nudge the previous position so the next step gains velocity.
    this.px -= dx;
    this.py -= dy;
  }

  speed() {
    const dx = this.x - this.px;
    const dy = this.y - this.py;
    return Math.sqrt(dx * dx + dy * dy);
  }
}

export class Link {
  constructor(a, b, stiffness = 1, breakAt = 0, radius = 5) {
    this.a = a;
    this.b = b;
    this.rest = distance(a.x, a.y, b.x, b.y);
    this.stiffness = stiffness;
    // breakAt of 0 means unbreakable; otherwise the link snaps when it is
    // stretched past rest * breakAt.
    this.breakAt = breakAt;
    this.broken = false;
    // Collision thickness: a link is a solid capsule, not just a line, so
    // a ball can roll along a beam and a crate cannot slip through one.
    this.radius = radius;
  }

  solve() {
    if (this.broken) return;
    const a = this.a;
    const b = this.b;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d === 0) return;
    if (this.breakAt > 0 && d > this.rest * this.breakAt) {
      this.broken = true;
      return;
    }
    const diff = (d - this.rest) / d;
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) return;
    const pull = diff * this.stiffness;
    const ax = dx * pull * (a.invMass / totalInv);
    const ay = dy * pull * (a.invMass / totalInv);
    const bx = dx * pull * (b.invMass / totalInv);
    const by = dy * pull * (b.invMass / totalInv);
    if (!a.fixed) {
      a.x += ax;
      a.y += ay;
    }
    if (!b.fixed) {
      b.x -= bx;
      b.y -= by;
    }
  }
}

export class PhysicsWorld {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.particles = [];
    this.links = [];
    this.solids = [];
    this.gravity = 0.55;
    this.wind = 0;
    this.groundY = height - 96;
    this.airDrag = 0.999;
    this.iterations = 5;
    this.time = 0;
    this.events = [];
  }

  addSolid(x, y, w, h) {
    // A static rectangle (a platform, a basket floor): particles rest on
    // it and slide off it, but it never moves.
    this.solids.push({ x, y, w, h });
    return this.solids[this.solids.length - 1];
  }

  addParticle(particle) {
    this.particles.push(particle);
    return particle;
  }

  addLink(link) {
    this.links.push(link);
    return link;
  }

  removeParticle(particle) {
    particle.dead = true;
    this.links = this.links.filter((l) => l.a !== particle && l.b !== particle);
  }

  explode(x, y, power, radius) {
    // A radial blast: every particle inside the radius is kicked away from
    // the centre, harder the closer it is. Links near the blast snap.
    for (const p of this.particles) {
      if (p.fixed || p.dead) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > radius || d === 0) continue;
      const force = power * (1 - d / radius) * p.invMass;
      p.kick((dx / d) * force, (dy / d) * force - force * 0.35);
    }
    for (const l of this.links) {
      if (distance(l.a.x, l.a.y, x, y) < radius * 0.6) l.broken = true;
      if (distance(l.b.x, l.b.y, x, y) < radius * 0.6) l.broken = true;
    }
    this.events.push({ type: 'explosion', x, y, radius, at: this.time });
  }

  step() {
    this.time += 1;
    const g = this.gravity;
    const w = this.wind;
    for (const p of this.particles) {
      if (p.fixed || p.dead) continue;
      const vx = (p.x - p.px) * this.airDrag;
      const vy = (p.y - p.py) * this.airDrag;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 6) p.trail.shift();
      p.px = p.x;
      p.py = p.y;
      p.x += vx + w * 0.06 * p.invMass;
      p.y += vy + g * p.invMass;
    }
    for (let i = 0; i < this.iterations; i++) {
      for (const l of this.links) l.solve();
      this.collideAll();
    }
    // Capsule and solid contacts run once per step, after the constraint
    // iterations: run inside the loop they fight the link solver over
    // exactly-touching contacts and pump energy into resting structures.
    this.collideCapsules();
    this.links = this.links.filter((l) => !l.broken);
    this.particles = this.particles.filter((p) => !p.dead);
  }

  collideAll() {
    const ground = this.groundY;
    for (const p of this.particles) {
      if (p.dead) continue;
      if (p.fixed) continue;
      if (p.y + p.r > ground) {
        p.y = ground - p.r;
        // Ground friction: kill some horizontal slide on impact.
        p.px += (p.x - p.px) * 0.12;
      }
      if (p.y - p.r < 0) {
        p.y = p.r;
      }
      if (p.x - p.r < 0) {
        p.x = p.r;
      }
      if (p.x + p.r > this.width) {
        p.x = this.width - p.r;
      }
    }
    // Circle against circle, for balls, wheels, the orb and beam ends.
    const list = this.particles;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.r <= 0) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.r <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const totalInv = a.invMass + b.invMass;
        if (totalInv === 0) continue;
        const ax = dx * push * (a.invMass / totalInv);
        const ay = dy * push * (a.invMass / totalInv);
        const bx = dx * push * (b.invMass / totalInv);
        const by = dy * push * (b.invMass / totalInv);
        if (!a.fixed) {
          a.x -= ax;
          a.y -= ay;
        }
        if (!b.fixed) {
          b.x += bx;
          b.y += by;
        }
      }
    }
  }

  collideCapsules() {
    const list = this.particles;
    // Link capsules against particles: a ball rolls on a beam, a crate
    // rests on a plank, nothing falls through a link's middle. A particle
    // already joined by a link to either end of the capsule is part of the
    // same piece, so it never collides with it (a plank's middle particle
    // sits exactly on its own long link). The push also moves the
    // particle's previous position by the same amount, so the correction
    // does not turn into velocity.
    const neighbours = new Map();
    for (const l of this.links) {
      if (!neighbours.has(l.a)) neighbours.set(l.a, new Set());
      if (!neighbours.has(l.b)) neighbours.set(l.b, new Set());
      neighbours.get(l.a).add(l.b);
      neighbours.get(l.b).add(l.a);
    }
    for (const l of this.links) {
      if (l.broken) continue;
      const ax = l.a.x;
      const ay = l.a.y;
      const abx = l.b.x - ax;
      const aby = l.b.y - ay;
      const len2 = abx * abx + aby * aby;
      if (len2 === 0) continue;
      for (const p of list) {
        if (p.dead || p === l.a || p === l.b || p.fixed) continue;
        const near = neighbours.get(p);
        if (near && (near.has(l.a) || near.has(l.b))) continue;
        let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + abx * t;
        const cy = ay + aby * t;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const min = l.radius + p.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        // Two-sided: the particle and the link's ends share the push by
        // inverse mass, so a beam resting on crate corners is held up by
        // them instead of sinking through. The push moves positions only:
        // leaving previous positions alone cancels the velocity along
        // the contact normal, which is what lets a resting stack stand
        // instead of sinking a little further every step.
        const totalInv = p.invMass + l.a.invMass + l.b.invMass;
        if (totalInv === 0) continue;
        const push = (min - d) / d;
        const ox = dx * push;
        const oy = dy * push;
        const pShare = p.invMass / totalInv;
        const aShare = (l.a.invMass / totalInv) * (1 - t);
        const bShare = (l.b.invMass / totalInv) * t;
        p.x += ox * pShare;
        p.y += oy * pShare;
        if (!l.a.fixed) {
          l.a.x -= ox * aShare;
          l.a.y -= oy * aShare;
        }
        if (!l.b.fixed) {
          l.b.x -= ox * bShare;
          l.b.y -= oy * bShare;
        }
        // Friction: kill most of the slide along the capsule, or a stack
        // of frictionless parts topples at the slightest asymmetry.
        const nx = dx / d;
        const ny = dy / d;
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const vn = vx * nx + vy * ny;
        const tx = vx - vn * nx;
        const ty = vy - vn * ny;
        p.px += tx * 0.6;
        p.py += ty * 0.6;
      }
    }
    // Static rectangles: a particle landing on one is pushed out along
    // the shortest exit. Position-only, like the capsules: the push
    // cancels the velocity into the solid so things rest on platforms.
    for (const s of this.solids) {
      for (const p of list) {
        if (p.dead || p.fixed) continue;
        const cx = p.x < s.x ? s.x : p.x > s.x + s.w ? s.x + s.w : p.x;
        const cy = p.y < s.y ? s.y : p.y > s.y + s.h ? s.y + s.h : p.y;
        let dx = p.x - cx;
        let dy = p.y - cy;
        let d2 = dx * dx + dy * dy;
        if (d2 === 0) {
          // Centre inside the rectangle: push out through the top.
          dx = 0;
          dy = -((p.y - s.y) + p.r);
          d2 = dy * dy;
        }
        if (d2 >= p.r * p.r) continue;
        const d = Math.sqrt(d2);
        const push = (p.r - d) / d;
        const ox = dx * push;
        const oy = dy * push;
        p.x += ox;
        p.y += oy;
        // Friction against the solid, same as for capsules.
        const nx = dx / d;
        const ny = dy / d;
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const vn = vx * nx + vy * ny;
        const tx = vx - vn * nx;
        const ty = vy - vn * ny;
        p.px += tx * 0.6;
        p.py += ty * 0.6;
      }
    }
  }

  kineticEnergy() {
    let total = 0;
    for (const p of this.particles) {
      if (p.dead) continue;
      const s = p.speed();
      total += 0.5 * p.mass * s * s;
    }
    return total;
  }
}
