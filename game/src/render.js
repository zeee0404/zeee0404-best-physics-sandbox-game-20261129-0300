// render.js — draws a SandboxWorld onto any 2D canvas context.
// Every draw function takes the context and the world, so the browser game
// and the headless screenshot renderer share exactly the same picture.
// No DOM access here: the caller owns the canvas.

import { WORLD_HEIGHT, WORLD_WIDTH } from './world.js';

const TOOLBAR_HEIGHT = 92;

// roundRect is not in every canvas build, so draw the same shape by hand.
export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackground(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  sky.addColorStop(0, '#8ecae6');
  sky.addColorStop(0.55, '#cdeffb');
  sky.addColorStop(1, '#fdf3d0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Sun with a soft halo, top right.
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(1130, 92, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(1130, 92, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Drifting clouds, placed by the world's clock so they move in play.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const drift = (world.physics.time * 0.25) % 1400;
  drawCloud(ctx, 200 - drift, 80, 1);
  drawCloud(ctx, 640 - drift, 130, 0.7);
  drawCloud(ctx, 1080 - drift, 60, 1.2);

  // Distant hills.
  ctx.fillStyle = '#a7c957';
  ctx.beginPath();
  ctx.moveTo(0, world.physics.groundY);
  ctx.quadraticCurveTo(320, 470, 640, world.physics.groundY);
  ctx.quadraticCurveTo(960, 500, WORLD_WIDTH, world.physics.groundY);
  ctx.closePath();
  ctx.fill();

  // Ground: dirt with a grassy top edge.
  const ground = world.physics.groundY;
  ctx.fillStyle = '#8a5a28';
  ctx.fillRect(0, ground, WORLD_WIDTH, WORLD_HEIGHT - ground);
  ctx.fillStyle = '#6f4520';
  for (let x = 0; x < WORLD_WIDTH; x += 48) {
    ctx.fillRect(x + 8, ground + 26, 22, 8);
    ctx.fillRect(x + 28, ground + 58, 16, 7);
  }
  ctx.fillStyle = '#7fb069';
  ctx.fillRect(0, ground, WORLD_WIDTH, 12);
  ctx.fillStyle = '#5d9150';
  for (let x = 6; x < WORLD_WIDTH; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, ground + 12);
    ctx.lineTo(x + 5, ground - 4);
    ctx.lineTo(x + 10, ground + 12);
    ctx.fill();
  }
}

export function drawCloud(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.arc(28, -8, 30, 0, Math.PI * 2);
  ctx.arc(60, 0, 24, 0, Math.PI * 2);
  ctx.arc(30, 10, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawPlatforms(ctx, world) {
  for (const p of world.platforms) {
    ctx.fillStyle = '#6c584c';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#a98467';
    ctx.fillRect(p.x, p.y, p.w, 6);
    ctx.fillStyle = '#57453b';
    for (let x = p.x + 14; x < p.x + p.w; x += 34) {
      ctx.fillRect(x, p.y + 8, 3, p.h - 8);
    }
  }
}

export function drawTarget(ctx, world) {
  const t = world.target;
  // Basket: striped backboard, open hoop, and a glowing rim.
  ctx.save();
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(t.x - 8, t.y - 96, 10, 96);
  ctx.fillStyle = '#fff';
  ctx.fillRect(t.x - 8, t.y - 96, 10, 12);
  ctx.fillRect(t.x - 8, t.y - 70, 10, 12);
  ctx.fillRect(t.x - 8, t.y - 44, 10, 12);
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(t.x + t.w / 2, t.y, t.w / 2, 14, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#f2e6c9';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(t.x + 6, t.y + 4);
  ctx.lineTo(t.x + 14, t.y + t.h - 8);
  ctx.moveTo(t.x + t.w / 2, t.y + 6);
  ctx.lineTo(t.x + t.w / 2, t.y + t.h - 4);
  ctx.moveTo(t.x + t.w - 6, t.y + 4);
  ctx.lineTo(t.x + t.w - 14, t.y + t.h - 8);
  ctx.stroke();
  // The ledge the orb rests on once it drops in.
  ctx.fillStyle = '#6c584c';
  ctx.fillRect(t.x, t.y + t.h - 15, t.w, 12);
  ctx.fillStyle = '#a98467';
  ctx.fillRect(t.x, t.y + t.h - 15, t.w, 4);
  ctx.fillStyle = '#2b2d42';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TARGET', t.x + t.w / 2, t.y - 106);
  ctx.restore();
}

export function drawLinks(ctx, world) {
  for (const link of world.links) {
    const a = link.a;
    const b = link.b;
    const kind = a.kind === 'rope' || b.kind === 'rope' ? 'rope' : a.kind;
    ctx.save();
    if (kind === 'rope') {
      ctx.strokeStyle = '#c9b489';
      ctx.lineWidth = 3;
    } else if (kind === 'beam') {
      ctx.strokeStyle = '#b5773a';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
    } else if (kind === 'plank') {
      ctx.strokeStyle = '#d9a45b';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
    } else {
      ctx.strokeStyle = '#7fb069';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (kind === 'beam' || kind === 'plank') {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 3);
      ctx.lineTo(b.x, b.y - 3);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Bolt heads on beam and plank joints.
  for (const p of world.particles) {
    if (p.kind !== 'beam' && p.kind !== 'plank') continue;
    ctx.fillStyle = '#5d3a17';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawParticles(ctx, world) {
  for (const p of world.particles) {
    if (p.dead) continue;
    // Motion trail for fast parts, so collapse reads as movement.
    if (p.trail.length > 1 && p.speed() > 3) {
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = Math.max(2, p.r * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.trail[0].x, p.trail[0].y);
      for (const t of p.trail) ctx.lineTo(t.x, t.y);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    if (p.kind === 'ball' || p.kind === 'wheel' || p.kind === 'orb') {
      const glow = p.kind === 'orb';
      if (glow) {
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (p.kind === 'wheel') {
        ctx.strokeStyle = '#f2e6c9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        const spin = world.physics.time * 0.05 + p.x * 0.02;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(spin) * p.r * 0.8, p.y + Math.sin(spin) * p.r * 0.8);
        ctx.stroke();
      }
      if (p.kind === 'orb') {
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(p.x - 5, p.y - 5, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (p.kind === 'ball') {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(p.x - 6, p.y - 6, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === 'crate') {
      // Crate corners are drawn by their links; mark the corner knobs.
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'rope') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawEffects(ctx, world) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, c.life / 60);
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size);
    ctx.restore();
  }
  for (const e of world.physics.events.slice(-3)) {
    const age = world.physics.time - e.at;
    if (age > 24) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 24);
    ctx.strokeStyle = '#ff9f1c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius * (0.3 + age / 18), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 26 * (1 - age / 30), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawHud(ctx, world, options = {}) {
  const selected = options.selectedTool || 'beam';
  // Top bar: title, score, gravity and wind readouts.
  ctx.save();
  ctx.fillStyle = 'rgba(43,45,66,0.88)';
  ctx.fillRect(0, 0, WORLD_WIDTH, 54);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('RUBBLE YARD', 18, 36);
  ctx.fillStyle = '#f2e6c9';
  ctx.font = '16px sans-serif';
  ctx.fillText('build it · break it · land the orb', 240, 35);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(world.scoreText(), WORLD_WIDTH - 18, 36);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#cdeffb';
  const windArrow = world.physics.wind > 0.15 ? '→' : world.physics.wind < -0.15 ? '←' : '·';
  ctx.fillText(`gravity ${world.physics.gravity.toFixed(2)}   wind ${windArrow} ${Math.abs(world.physics.wind).toFixed(1)}`, WORLD_WIDTH - 190, 35);
  ctx.restore();

  // Goal banner, when a message is live.
  if (world.message && world.physics.time <= world.messageUntil) {
    ctx.save();
    ctx.fillStyle = world.goalReached ? 'rgba(127,176,105,0.94)' : 'rgba(43,45,66,0.88)';
    const text = world.message;
    ctx.font = 'bold 24px sans-serif';
    const w = ctx.measureText(text).width + 48;
    const x = (WORLD_WIDTH - w) / 2;
    roundRectPath(ctx, x, 66, w, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(text, WORLD_WIDTH / 2, 96);
    ctx.restore();
  }

  if (world.paused) {
    ctx.save();
    ctx.fillStyle = 'rgba(43,45,66,0.55)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    ctx.restore();
  }
}

export const TOOLBAR_TOOLS = [
  { id: 'beam', name: 'Beam', key: '1', hint: 'click to place' },
  { id: 'plank', name: 'Plank', key: '2', hint: 'click to place' },
  { id: 'ball', name: 'Ball', key: '3', hint: 'click to drop' },
  { id: 'wheel', name: 'Wheel', key: '4', hint: 'click to drop' },
  { id: 'rope', name: 'Rope', key: '5', hint: 'click to hang' },
  { id: 'orb', name: 'Orb', key: '6', hint: 'the golden goal' },
  { id: 'crate', name: 'Crate', key: '7', hint: 'stackable' },
  { id: 'bomb', name: 'Bomb', key: 'B', hint: 'click to blast' },
  { id: 'erase', name: 'Erase', key: 'E', hint: 'click a part' },
];

export function drawToolbar(ctx, world, options = {}) {
  const selected = options.selectedTool || 'beam';
  const y0 = WORLD_HEIGHT - TOOLBAR_HEIGHT;
  ctx.save();
  ctx.fillStyle = 'rgba(43,45,66,0.94)';
  ctx.fillRect(0, y0, WORLD_WIDTH, TOOLBAR_HEIGHT);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(0, y0, WORLD_WIDTH, 4);

  const slotW = 100;
  const slotH = 64;
  TOOLBAR_TOOLS.forEach((tool, i) => {
    const x = 14 + i * (slotW + 6);
    const y = y0 + 14;
    const active = tool.id === selected;
    ctx.fillStyle = active ? '#ffd23f' : '#4a4e69';
    roundRectPath(ctx, x, y, slotW, slotH, 8);
    ctx.fill();
    ctx.fillStyle = active ? '#2b2d42' : '#f2e6c9';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tool.name, x + slotW / 2, y + 22);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = active ? '#2b2d42' : '#c9c9c9';
    ctx.fillText(`[${tool.key}] ${tool.hint}`, x + slotW / 2, y + 42);
    drawToolIcon(ctx, tool.id, x + slotW / 2, y + 56, active);
  });

  // Action buttons on the right.
  const bx = WORLD_WIDTH - 250;
  const by = y0 + 14;
  const buttons = ['Pause [P]', 'Clear [C]', 'Wind [W]', 'Gravity [G]'];
  buttons.forEach((label, i) => {
    const x = bx + i * 62;
    ctx.fillStyle = '#e4572e';
    roundRectPath(ctx, x, by, 56, slotH, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    const parts = label.split(' ');
    ctx.fillText(parts[0], x + 28, by + 26);
    ctx.fillText(parts[1] || '', x + 28, by + 44);
  });
  ctx.restore();
}

export function drawToolIcon(ctx, id, cx, cy, active) {
  ctx.save();
  ctx.strokeStyle = active ? '#2b2d42' : '#f2e6c9';
  ctx.fillStyle = active ? '#2b2d42' : '#f2e6c9';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (id === 'beam' || id === 'plank') {
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy);
    ctx.lineTo(cx + 16, cy);
    ctx.stroke();
  } else if (id === 'ball' || id === 'orb') {
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'wheel') {
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'rope') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();
  } else if (id === 'crate') {
    ctx.strokeRect(cx - 9, cy - 11, 18, 18);
  } else if (id === 'bomb') {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'erase') {
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 8);
    ctx.lineTo(cx + 8, cy + 8);
    ctx.moveTo(cx + 8, cy - 8);
    ctx.lineTo(cx - 8, cy + 8);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawScene(ctx, world, options = {}) {
  ctx.save();
  if (world.shake > 0.5) {
    const s = world.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawBackground(ctx, world);
  drawPlatforms(ctx, world);
  drawTarget(ctx, world);
  drawLinks(ctx, world);
  drawParticles(ctx, world);
  drawEffects(ctx, world);
  drawHud(ctx, world, options);
  drawToolbar(ctx, world, options);
  ctx.restore();
}
