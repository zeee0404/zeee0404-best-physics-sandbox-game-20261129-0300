// input.js — mouse, touch and keyboard wiring for Rubble Yard.
// This is the only module besides main.js that touches the DOM, and it is
// only constructed by main.js. The physics, world and render modules never
// see an event: input translates events into game actions and hands them
// to callbacks the game owns.

import { TOOL_KEYS, applyTool, pointIsInToolbar, toolAtToolbar } from './tools.js';

export class InputHandler {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.dragging = false;
    this.dragStart = null;
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
  }

  canvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  onPointerDown(event) {
    event.preventDefault();
    const point = this.canvasPoint(event);
    const game = this.game;
    if (pointIsInToolbar(point.x, point.y)) {
      const tool = toolAtToolbar(point.x);
      if (tool) {
        game.selectTool(tool);
        return;
      }
      const action = game.toolbarActionAt(point.x);
      if (action) {
        game.runToolbarAction(action);
        return;
      }
    }
    this.dragging = true;
    this.dragStart = point;
    game.pointerDown(point);
  }

  onPointerMove(event) {
    if (!this.dragging || !this.dragStart) return;
    const point = this.canvasPoint(event);
    this.game.pointerDrag(this.dragStart, point);
  }

  onPointerUp(event) {
    if (!this.dragging) return;
    this.dragging = false;
    const point = this.canvasPoint(event);
    const game = this.game;
    if (!this.dragStart) return;
    const dx = point.x - this.dragStart.x;
    const dy = point.y - this.dragStart.y;
    const angle = Math.atan2(dy, dx);
    const used = applyTool(game.world, game.selectedTool, this.dragStart.x, this.dragStart.y, angle);
    if (used) game.afterPlace(game.selectedTool);
    this.dragStart = null;
  }

  onKeyDown(event) {
    const game = this.game;
    const key = event.key;
    if (TOOL_KEYS[key]) {
      game.selectTool(TOOL_KEYS[key]);
      return;
    }
    switch (key.toLowerCase()) {
      case ' ':
        event.preventDefault();
        game.togglePause();
        break;
      case 'p':
        game.togglePause();
        break;
      case 'c':
        game.clearYard();
        break;
      case 'w':
        game.cycleWind();
        break;
      case 'g':
        game.cycleGravity();
        break;
      case 'm':
        game.toggleMute();
        break;
      case 'r':
        game.resetYard();
        break;
      default:
        break;
    }
  }

  detach() {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
