import type { SkierInput } from '../core/types';

/**
 * Touch-first controls (multi-touch, pointer events):
 *  LEFT half  — floating joystick: X = lean/edge left-right, Y = pull down to lean back (load the rope).
 *  RIGHT side — big LOAD/POP pad: hold = crouch & load, release = extend (pop).
 * RIGHT pad sideways drag — rotate (quick drag = turn only; hold first then drag = load + turn).
 * Keyboard fallback (desktop testing): ←/→ or A/D, ↑/↓ or W/S, Space = load/pop, Q/E = rotate.
 * Edge dead-zones keep touches that start within `edgeGuard` px of the screen edge from counting.
 */
export interface ControlSettings { sensitivity: number; joystickRadius: number; leftHanded: boolean; haptics: boolean }

export class MobileInputController {
  state: SkierInput = { steer: 0, lean: 0, load: false, rotate: 0 };
  private popStart = { x: 0, t: 0 };
  private popMode: 'undecided' | 'load' | 'turn' | 'load+turn' = 'undecided';
  private loadTimer = 0;
  rotateRadius = 55; // px of horizontal drag for full rotation effort
  private stickId: number | null = null;
  private popId: number | null = null;
  private origin = { x: 0, y: 0 };
  private keys = new Set<string>();
  edgeGuard = 14;
  onPopPress?: () => void;
  onPopRelease?: () => void;

  constructor(layer: HTMLElement, private stickEl: HTMLElement, private knobEl: HTMLElement, private popEl: HTMLElement, public settings: ControlSettings) {
    layer.addEventListener('pointerdown', this.down, { passive: false });
    window.addEventListener('pointermove', this.move, { passive: false });
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.up);
    window.addEventListener('keydown', (e) => { this.keys.add(e.code); if (e.code === 'Space') { if (!this.state.load) this.onPopPress?.(); e.preventDefault(); } this.fromKeys(); });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') this.onPopRelease?.(); this.fromKeys(); });
    this.applyLayout();
  }

  applyLayout() {
    this.popEl.classList.toggle('left', this.settings.leftHanded);
  }

  private isStickSide(x: number) {
    const half = window.innerWidth / 2;
    return this.settings.leftHanded ? x > half : x < half;
  }

  private down = (e: PointerEvent) => {
    const W = window.innerWidth, H = window.innerHeight;
    if (e.clientX < this.edgeGuard || e.clientX > W - this.edgeGuard || e.clientY > H - this.edgeGuard) return;
    const target = e.target as HTMLElement;
    if (target.closest('.ui-btn')) return;
    e.preventDefault();
    if (target.closest('#pop') || (!this.isStickSide(e.clientX) && this.popId === null)) {
      if (this.popId !== null) return;
      // Right pad: a quick sideways drag = TURN (no crouch). Holding still first = LOAD;
      // dragging after loading = LOAD + TURN (wake tricks: release pops and keeps the turn).
      this.popId = e.pointerId;
      this.popStart = { x: e.clientX, t: performance.now() };
      this.popMode = 'undecided';
      this.popEl.classList.add('active');
      clearTimeout(this.loadTimer);
      this.loadTimer = window.setTimeout(() => {
        if (this.popId === e.pointerId && this.popMode === 'undecided') { this.popMode = 'load'; this.state.load = true; this.onPopPress?.(); }
      }, 120);
      return;
    }
    if (this.stickId !== null) return;
    this.stickId = e.pointerId;
    this.origin = { x: e.clientX, y: e.clientY };
    this.stickEl.style.left = `${e.clientX}px`; this.stickEl.style.top = `${e.clientY}px`;
    this.stickEl.classList.add('active');
    this.knobEl.style.transform = 'translate(-50%,-50%)';
  };

  private move = (e: PointerEvent) => {
    if (e.pointerId === this.popId) {
      e.preventDefault();
      const dx = e.clientX - this.popStart.x;
      if (this.popMode === 'undecided' && Math.abs(dx) > 14) this.popMode = 'turn';
      else if (this.popMode === 'load' && Math.abs(dx) > 14) this.popMode = 'load+turn';
      if (this.popMode === 'turn' || this.popMode === 'load+turn') {
        const r = Math.max(-1, Math.min(1, (dx - Math.sign(dx) * 14) / this.rotateRadius));
        this.state.rotate = r;
        this.popEl.style.setProperty('--rot', `${r * 40}deg`);
      }
      return;
    }
    if (e.pointerId !== this.stickId) return;
    e.preventDefault();
    const r = this.settings.joystickRadius;
    let dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    if (d > r) { dx *= r / d; dy *= r / d; }
    this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), 1 / this.settings.sensitivity);
    this.state.steer = curve(dx / r);
    this.state.lean = curve(dy / r); // pull down/back = lean back against the rope
  };

  private up = (e: PointerEvent) => {
    if (e.pointerId === this.stickId) {
      this.stickId = null; this.state.steer = 0; this.state.lean = 0;
      this.stickEl.classList.remove('active');
    }
    if (e.pointerId === this.popId) {
      this.popId = null; this.state.load = false; this.state.rotate = 0;
      clearTimeout(this.loadTimer);
      this.popEl.classList.remove('active');
      this.popEl.style.setProperty('--rot', '0deg');
      if (this.popMode === 'load' || this.popMode === 'load+turn') this.onPopRelease?.();
      this.popMode = 'undecided';
    }
  };

  private fromKeys() {
    const k = this.keys;
    this.state.steer = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
    this.state.lean = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
    if (this.popId === null) {
      this.state.load = k.has('Space');
      this.state.rotate = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    }
  }

  vibrate(ms: number) { if (this.settings.haptics && 'vibrate' in navigator) try { navigator.vibrate(ms); } catch { /* ignore */ } }
}
