// world.js — the sandbox state: what the player builds, what the goal is,
// and the three preset scenes the screenshots are rendered from.
// A "part" is a small bundle of particles and links: a beam is two
// particles joined by a stiff link, a plank is three, a rope is a chain,
// a ball or wheel is a single round particle. The world also owns the
// score, the target basket, and the win banner.

import { Link, Particle, PhysicsWorld, clamp, makeRng } from './physics.js';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const MATERIALS = {
  beam: { color: '#b5773a', dark: '#8a5a28', label: 'Beam' },
  plank: { color: '#d9a45b', dark: '#a87c3c', label: 'Plank' },
  ball: { color: '#e4572e', dark: '#b23a1d', label: 'Ball' },
  wheel: { color: '#3e5c76', dark: '#2a4157', label: 'Wheel' },
  rope: { color: '#f2e6c9', dark: '#c9b489', label: 'Rope' },
  orb: { color: '#ffd23f', dark: '#c9a227', label: 'Orb' },
  crate: { color: '#7fb069', dark: '#557a44', label: 'Crate' },
};

export class SandboxWorld {
  constructor(seed = 1) {
    this.physics = new PhysicsWorld(WORLD_WIDTH, WORLD_HEIGHT);
    this.rng = makeRng(seed);
    this.score = 0;
    this.goalReached = false;
    this.goalAt = 0;
    this.brokenLinks = 0;
    this.bombsUsed = 0;
    this.paused = false;
    this.message = '';
    this.messageUntil = 0;
    this.confetti = [];
    this.shake = 0;
    // The target basket: a striped hoop the golden orb must land in.
    this.target = { x: 1050, y: 470, w: 120, h: 90 };
    // Two raised platforms frame the yard. The left one stays clear of
    // the tower's footprint so it never cuts across a structure.
    this.platforms = [
      { x: 20, y: 470, w: 150, h: 18 },
      { x: 930, y: 470, w: 120, h: 18 },
    ];
    // The basket's floor: a ledge under the hoop that catches the orb.
    this.basketFloor = { x: 1050, y: 545, w: 120, h: 12 };
    for (const p of this.platforms) this.physics.addSolid(p.x, p.y, p.w, p.h);
    this.physics.addSolid(this.basketFloor.x, this.basketFloor.y, this.basketFloor.w, this.basketFloor.h);
    this.cratesScored = new Set();
    this.crateSeq = 0;
  }

  get particles() {
    return this.physics.particles;
  }

  get links() {
    return this.physics.links;
  }

  announce(text, steps = 150) {
    this.message = text;
    this.messageUntil = this.physics.time + steps;
  }

  // ---- part builders: each returns the particles it added ----

  buildBeam(x, y, angle = 0) {
    const len = 96;
    const dx = Math.cos(angle) * len * 0.5;
    const dy = Math.sin(angle) * len * 0.5;
    const a = new Particle(x - dx, y - dy, 7, 2, { color: MATERIALS.beam.color, kind: 'beam' });
    const b = new Particle(x + dx, y + dy, 7, 2, { color: MATERIALS.beam.color, kind: 'beam' });
    this.physics.addParticle(a);
    this.physics.addParticle(b);
    this.physics.addLink(new Link(a, b, 1, 1.35, 7));
    return [a, b];
  }

  buildPlank(x, y, angle = 0) {
    const len = 70;
    const dx = Math.cos(angle) * len * 0.5;
    const dy = Math.sin(angle) * len * 0.5;
    const pts = [];
    for (let i = -1; i <= 1; i++) {
      const p = new Particle(x + dx * i, y + dy * i, 6, 1.4, { color: MATERIALS.plank.color, kind: 'plank' });
      this.physics.addParticle(p);
      pts.push(p);
    }
    this.physics.addLink(new Link(pts[0], pts[1], 1, 1.4, 6));
    this.physics.addLink(new Link(pts[1], pts[2], 1, 1.4, 6));
    this.physics.addLink(new Link(pts[0], pts[2], 0.6, 1.6, 6));
    return pts;
  }

  buildBall(x, y) {
    const p = new Particle(x, y, 19, 3, { color: MATERIALS.ball.color, kind: 'ball' });
    this.physics.addParticle(p);
    return [p];
  }

  buildWheel(x, y) {
    const p = new Particle(x, y, 27, 4, { color: MATERIALS.wheel.color, kind: 'wheel' });
    this.physics.addParticle(p);
    return [p];
  }

  buildRope(x, y) {
    // A rope hangs from a fixed anchor and swings freely.
    const anchor = new Particle(x, y, 4, 1, { color: MATERIALS.rope.dark, kind: 'rope', fixed: true });
    this.physics.addParticle(anchor);
    const pts = [anchor];
    let prev = anchor;
    for (let i = 1; i <= 5; i++) {
      const p = new Particle(x + (this.rng() - 0.5) * 4, y + i * 22, 4, 0.6, { color: MATERIALS.rope.color, kind: 'rope' });
      this.physics.addParticle(p);
      this.physics.addLink(new Link(prev, p, 1, 0, 2));
      pts.push(p);
      prev = p;
    }
    return pts;
  }

  buildOrb(x, y) {
    const p = new Particle(x, y, 17, 2.5, { color: MATERIALS.orb.color, kind: 'orb', label: 'orb' });
    this.physics.addParticle(p);
    return [p];
  }

  buildCrate(x, y) {
    // A crate is four corner particles braced by cross links: rigid enough
    // to stack, weak enough to burst apart under a hard hit.
    const half = 26;
    const corners = [];
    const crateId = this.crateSeq++;
    for (const [ox, oy] of [[-half, -half], [half, -half], [half, half], [-half, half]]) {
      const p = new Particle(x + ox, y + oy, 6, 1.6, { color: MATERIALS.crate.color, kind: 'crate' });
      p.crateId = crateId;
      p.spawnY = y;
      this.physics.addParticle(p);
      corners.push(p);
    }
    const [a, b, c, d] = corners;
    this.physics.addLink(new Link(a, b, 1, 1.5, 5));
    this.physics.addLink(new Link(b, c, 1, 1.5, 5));
    this.physics.addLink(new Link(c, d, 1, 1.5, 5));
    this.physics.addLink(new Link(d, a, 1, 1.5, 5));
    this.physics.addLink(new Link(a, c, 0.5, 1.8, 5));
    this.physics.addLink(new Link(b, d, 0.5, 1.8, 5));
    return corners;
  }

  buildTower(cx, baseY, floors) {
    // A wobbly tower of braced crates with a beam roof between layers,
    // the classic first thing every player builds — and the first thing
    // they knock down. Every layer rests exactly on the one below: a
    // crate's top corners touch its roof beam (13 px: corner radius 6 +
    // beam radius 7), and the next crate's bottom corners touch that
    // same beam, so the tower stands still until the player interferes.
    let crateY = baseY - 32;
    for (let f = 0; f < floors; f++) {
      this.buildCrate(cx, crateY);
      const roofY = crateY - 39;
      this.buildBeam(cx, roofY, 0);
      crateY = roofY - 39;
    }
  }

  buildCart(cx, y) {
    // A little cart: two wheels joined by a plank bed, ready to roll.
    const w1 = this.buildWheel(cx - 46, y)[0];
    const w2 = this.buildWheel(cx + 46, y)[0];
    const bed = this.buildPlank(cx, y - 34, 0);
    this.physics.addLink(new Link(w1, bed[0], 0.9, 1.6, 6));
    this.physics.addLink(new Link(w2, bed[2], 0.9, 1.6, 6));
    return [w1, w2, ...bed];
  }

  detonate(x, y) {
    this.bombsUsed += 1;
    this.shake = 14;
    this.physics.explode(x, y, 26, 210);
    this.spawnBurst(x, y, '#ff9f1c', 26);
  }

  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = this.rng() * Math.PI * 2;
      const speed = 2 + this.rng() * 7;
      this.confetti.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        life: 40 + Math.floor(this.rng() * 30),
        color,
        size: 3 + this.rng() * 5,
      });
    }
  }

  clearAll() {
    this.physics.particles = [];
    this.physics.links = [];
    this.confetti = [];
    this.score = 0;
    this.goalReached = false;
    this.cratesScored.clear();
  }

  step() {
    if (this.paused) return;
    const before = this.physics.links.length;
    this.physics.step();
    this.brokenLinks += Math.max(0, before - this.physics.links.length);
    if (this.shake > 0) this.shake *= 0.86;
    for (const c of this.confetti) {
      c.x += c.vx;
      c.y += c.vy;
      c.vy += 0.25;
      c.life -= 1;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < WORLD_HEIGHT);
    this.checkGoal();
  }

  checkGoal() {
    if (this.goalReached) return;
    const t = this.target;
    for (const p of this.physics.particles) {
      if (p.kind !== 'orb' || p.dead) continue;
      if (p.x > t.x && p.x < t.x + t.w && p.y > t.y - 10 && p.y < t.y + t.h) {
        this.goalReached = true;
        this.goalAt = this.physics.time;
        this.score += 100;
        this.announce('GOAL!  Orb in the basket  +100', 220);
        this.spawnBurst(p.x, p.y, '#ffd23f', 60);
        this.spawnBurst(p.x, p.y, '#7fb069', 40);
        return;
      }
    }
    // Crates knocked off their platform are worth 25 each — once per
    // crate, and only when it fell from up high (a crate placed straight
    // on the ground never scores).
    for (const p of this.physics.particles) {
      if (p.kind !== 'crate' || p.dead) continue;
      if (this.cratesScored.has(p.crateId)) continue;
      if (p.spawnY > this.physics.groundY - 100) continue;
      if (p.y > this.physics.groundY - 8) {
        this.cratesScored.add(p.crateId);
        this.score += 25;
        this.announce('Crate down!  +25', 120);
      }
    }
  }

  scoreText() {
    return `SCORE ${this.score}`;
  }
}

// ---- preset scenes: deterministic, so screenshots are reproducible ----

export function buildStartScene() {
  const world = new SandboxWorld(7);
  world.buildTower(240, world.physics.groundY, 4);
  world.buildCart(560, world.physics.groundY - 27);
  world.buildBall(700, world.physics.groundY - 19);
  world.buildRope(880, 120);
  world.buildOrb(220, 180);
  world.buildCrate(990, 430);
  world.buildPlank(990, 380, 0.2);
  for (let i = 0; i < 45; i++) world.step();
  world.announce('Build a tower. Break it. Land the orb!', 9999);
  return world;
}

export function buildPlayScene() {
  // Same yard, but a bomb has just gone off at the tower's base and the
  // whole structure is mid-collapse, parts flying.
  const world = new SandboxWorld(7);
  world.buildTower(240, world.physics.groundY, 4);
  world.buildCart(560, world.physics.groundY - 27);
  world.buildBall(700, world.physics.groundY - 19);
  world.buildRope(880, 120);
  world.buildOrb(220, 180);
  world.buildCrate(990, 430);
  world.buildPlank(990, 380, 0.2);
  for (let i = 0; i < 30; i++) world.step();
  world.physics.wind = 0.9;
  world.detonate(240, world.physics.groundY - 60);
  for (let i = 0; i < 14; i++) world.step();
  world.announce('BOOM!  The tower is coming down…', 9999);
  return world;
}

export function buildEndScene() {
  // The aftermath: rubble on the ground, the orb resting in the basket,
  // confetti in the air, the score on the board.
  const world = new SandboxWorld(11);
  world.buildTower(240, world.physics.groundY, 4);
  world.buildCart(560, world.physics.groundY - 27);
  world.buildBall(700, world.physics.groundY - 19);
  world.buildRope(880, 120);
  world.buildOrb(220, 180);
  world.buildCrate(990, 430);
  for (let i = 0; i < 30; i++) world.step();
  world.detonate(240, world.physics.groundY - 60);
  for (let i = 0; i < 160; i++) world.step();
  // Nudge the orb into the basket for the victory shot: resting exactly
  // on the basket floor, so it sits still for the picture.
  const orb = world.physics.particles.find((p) => p.kind === 'orb');
  if (orb) {
    orb.x = world.target.x + world.target.w / 2;
    orb.y = world.basketFloor.y - 17;
    orb.px = orb.x;
    orb.py = orb.y;
  }
  world.checkGoal();
  for (let i = 0; i < 40; i++) world.step();
  return world;
}

export function clampWorld(value, low, high) {
  return clamp(value, low, high);
}
