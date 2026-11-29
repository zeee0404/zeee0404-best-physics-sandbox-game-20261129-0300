// main.js — the browser entry for Rubble Yard. It owns the canvas, the
// animation loop and the game object the input handler calls into. The
// simulation itself lives in physics.js and world.js, the picture in
// render.js, so this file is only wiring: find the canvas, start the
// world, step it, draw it.
//
// Open game/index.html with ?shot=start, ?shot=play or ?shot=end to see
// the three staged scenes the screenshots are rendered from.

import { SandboxWorld, WORLD_HEIGHT, WORLD_WIDTH, buildEndScene, buildPlayScene, buildStartScene } from './world.js';
import { drawScene } from './render.js';
import { InputHandler } from './input.js';
import { applyTool, cycleGravity, cycleWind } from './tools.js';
import { isMuted, playClick, playExplosion, playGoal, playPlace, playSnap, playThud, setMuted } from './audio.js';

export class RubbleYardGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new SandboxWorld(20261129);
    this.selectedTool = 'beam';
    this.lastEnergy = 0;
    this.lastGoalState = false;
    this.lastBroken = 0;
    this.hud = document.getElementById('hud');
    this.setupOpeningYard();
  }

  setupOpeningYard() {
    // The player starts with a half-built yard, not an empty one: a small
    // tower to finish, a cart to roll, and the orb waiting on its perch.
    this.world.buildTower(240, this.world.physics.groundY, 3);
    this.world.buildCart(560, this.world.physics.groundY - 27);
    this.world.buildBall(700, this.world.physics.groundY - 19);
    this.world.buildOrb(220, 180);
    this.world.announce('Build a tower. Break it. Land the orb!', 400);
  }

  selectTool(toolId) {
    this.selectedTool = toolId;
    playClick();
    this.updateHud();
  }

  pointerDown(point) {
    // A click on the yard places immediately for one-shot tools.
    if (this.selectedTool === 'bomb') {
      applyTool(this.world, 'bomb', point.x, point.y);
      playExplosion();
    }
  }

  pointerDrag(start, point) {
    // Dragging shows the aim: beams and planks follow the drag angle.
    this.dragPreview = { start, point };
  }

  afterPlace(toolId) {
    if (toolId === 'bomb') playExplosion();
    else playPlace();
    this.updateHud();
  }

  togglePause() {
    this.world.paused = !this.world.paused;
    playClick();
    this.updateHud();
  }

  clearYard() {
    this.world.clearAll();
    playClick();
    this.updateHud();
  }

  resetYard() {
    this.world.clearAll();
    this.setupOpeningYard();
    playClick();
    this.updateHud();
  }

  cycleWind() {
    cycleWind(this.world);
    playClick();
    this.updateHud();
  }

  cycleGravity() {
    cycleGravity(this.world);
    playClick();
    this.updateHud();
  }

  toggleMute() {
    setMuted(!isMuted());
    this.updateHud();
  }

  toolbarActionAt(x) {
    // The four red action buttons sit at the toolbar's right end.
    const bx = WORLD_WIDTH - 250;
    if (x < bx) return null;
    const index = Math.floor((x - bx) / 62);
    return ['pause', 'clear', 'wind', 'gravity'][index] || null;
  }

  runToolbarAction(action) {
    if (action === 'pause') this.togglePause();
    else if (action === 'clear') this.clearYard();
    else if (action === 'wind') this.cycleWind();
    else if (action === 'gravity') this.cycleGravity();
  }

  updateHud() {
    if (!this.hud) return;
    const w = this.world;
    const gravityName = w.physics.gravity < 0.3 ? 'Moon' : w.physics.gravity > 0.8 ? 'Jupiter' : 'Earth';
    this.hud.textContent =
      `${w.scoreText()} · tool: ${this.selectedTool} · gravity: ${gravityName} · ` +
      `wind: ${w.physics.wind.toFixed(1)} · ${w.paused ? 'PAUSED' : 'running'} · ` +
      `sound: ${isMuted() ? 'off [M]' : 'on [M]'}`;
  }

  tick() {
    const world = this.world;
    const energyBefore = world.physics.kineticEnergy();
    world.step();
    const energyAfter = world.physics.kineticEnergy();
    // A sudden loss of energy means something hit hard: thud.
    if (energyBefore - energyAfter > 900) playThud(energyBefore - energyAfter);
    if (world.brokenLinks > this.lastBroken) {
      playSnap();
      this.lastBroken = world.brokenLinks;
    }
    if (world.goalReached && !this.lastGoalState) {
      playGoal();
      this.lastGoalState = true;
    }
    if (!world.goalReached) this.lastGoalState = false;
    this.lastEnergy = energyAfter;
    drawScene(this.ctx, world, { selectedTool: this.selectedTool });
    if (this.dragPreview) {
      this.drawDragPreview();
      this.dragPreview = null;
    }
    this.updateHud();
  }

  drawDragPreview() {
    const { start, point } = this.dragPreview;
    if (this.selectedTool !== 'beam' && this.selectedTool !== 'plank') return;
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,210,63,0.9)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    ctx.restore();
  }

  start() {
    const loop = () => {
      this.tick();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

function shotWorld(shot) {
  if (shot === 'play') return buildPlayScene();
  if (shot === 'end') return buildEndScene();
  return buildStartScene();
}

export function boot() {
  const canvas = document.getElementById('yard');
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const game = new RubbleYardGame(canvas);
  new InputHandler(canvas, game);
  if (shot) {
    // Staged scene mode: replace the opening yard with a preset and draw
    // it once, so a screenshot shows a fixed moment.
    game.world = shotWorld(shot);
    game.selectedTool = shot === 'play' ? 'bomb' : 'beam';
    drawScene(game.ctx, game.world, { selectedTool: game.selectedTool });
    game.updateHud();
    return game;
  }
  game.updateHud();
  game.start();
  return game;
}

boot();
