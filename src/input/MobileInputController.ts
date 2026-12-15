import type { SkierInput } from '../core/types';

/**
 * Touch-first controls (multi-touch, pointer events):
 *  LEFT half  — floating joystick: X = lean/edge left-right, Y = pull down to lean back (load the rope).
 *  RIGHT side — big LOAD/POP pad: hold = crouch & load, release = extend (pop).
 * RIGHT pad sideways drag — rotate (quick drag = turn only; hold first then drag = load + turn).
 * HOLD then drag sideways = wake-spin wind-up in 180° steps; HOLD then drag up/down = front/back flip.
 * Keyboard: ←/→ or A/D, ↑/↓ or W/S, Space = load/pop, Q/E = turn (with Space: spin wind-up, 1–4 = 180…720),
 * R/F with Space = front/back flip.
 * Edge dead-zones keep touches that start within `edgeGuard` px of the screen edge from counting.
 */
export interface ControlSettings { sensitivity: number; joystickRadius: number; leftHanded: boolean; haptics: boolean }

export class MobileInputController {
  state: SkierInput = { steer: 0, lean: 0, load: false, rotate: 0, flip: 0 };
  private popStart = { x: 0, y: 0, t: 0 };
  /** wind-up label shown on the pad while loading (e.g. 360 ⟳, BACK FLIP) */
  windLabel = '';
  private keyLevel = 1;
  private popMode: 'undecided' | 'load' | 'turn' | 'load+turn' = 'undecided';
  private loadTimer = 0;
  rotateRadius = 55; // px of horizontal drag for full rotation effort
  spinStepPx = 20; // px per 180° of wake-spin wind-up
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
    const hb = target.closest('.hold-btn') as HTMLElement | null;
    if (hb) {
      e.preventDefault();
      const k = hb.dataset.k as 'leg' | 'skiLine';
      this.holdIds.set(e.pointerId, k); this.state[k] = true; hb.classList.add('active');
      return;
    }
    e.preventDefault();
    if (target.closest('#pop') || (!this.isStickSide(e.clientX) && this.popId === null)) {
      if (this.popId !== null) return;
      // Right pad: a quick sideways drag = TURN (no crouch). Holding still first = LOAD;
      // dragging after loading = LOAD + TURN (wake tricks: release pops and keeps the turn).
      this.popId = e.pointerId;
      this.popStart = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.popMode = 'undecided';
      this.popEl.classList.add('active');
      clearTimeout(this.loadTimer);
      this.loadTimer = window.setTimeout(() => {
        if (this.popId === e.pointerId && this.popMode === 'undecided') { this.popMode = 'load'; this.state.load = true; this.onPopPress?.(); }
      }, 90);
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
      const dx = e.clientX - this.popStart.x, dy = e.clientY - this.popStart.y;
      if (this.popMode === 'undecided' && Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
        // a vertical drag can only mean a flip: start loading at once
        clearTimeout(this.loadTimer); this.popMode = 'load+turn'; this.state.load = true; this.onPopPress?.();
      } else if (this.popMode === 'undecided' && Math.abs(dx) > 14) this.popMode = 'turn';
      else if (this.popMode === 'load' && (Math.abs(dx) > 14 || Math.abs(dy) > 18)) this.popMode = 'load+turn';
      if (this.popMode === 'turn') {
        // surface turn: continuous twisting effort
        const r = Math.max(-1, Math.min(1, (dx - Math.sign(dx) * 14) / this.rotateRadius));
        this.state.rotate = r; this.state.flip = 0;
        this.popEl.style.setProperty('--rot', `${r * 40}deg`);
      } else if (this.popMode === 'load+turn') {
        // wake wind-up released with the pop: sideways = spin in 180° steps, up/down = front/back flip
        if (Math.abs(dy) > 18 && (Math.abs(dy) > Math.abs(dx) || this.state.flip)) {
          // flip; a sideways component adds a twist in 180° steps (BFLB, BFLO, FFLB…)
          this.state.flip = dy < 0 ? 1 : -1;
          const tw = Math.max(0, Math.min(3, Math.floor(Math.abs(dx) / (this.spinStepPx * 1.5))));
          this.state.rotate = Math.sign(dx) * tw * 0.36;
          this.windLabel = (dy < 0 ? 'FRONT FLIP' : 'BACK FLIP') + (tw ? ` + ${tw * 180}° ${dx > 0 ? '⟳' : '⟲'}` : '');
        } else {
          const level = Math.max(0, Math.min(4, Math.ceil((Math.abs(dx) - 14) / this.spinStepPx)));
          this.state.rotate = Math.sign(dx) * level * 0.36; this.state.flip = 0;
          this.windLabel = level ? `${level * 180}° ${dx > 0 ? '⟳' : '⟲'}` : '';
        }
        this.popEl.style.setProperty('--rot', '0deg');
        this.popEl.dataset.wind = this.windLabel;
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

  private holdIds = new Map<number, 'leg' | 'skiLine'>();
  private up = (e: PointerEvent) => {
    const hk = this.holdIds.get(e.pointerId);
    if (hk) { this.holdIds.delete(e.pointerId); this.state[hk] = false; document.querySelector(`.hold-btn[data-k="${hk}"]`)?.classList.remove('active'); }
    if (e.pointerId === this.stickId) {
      this.stickId = null; this.state.steer = 0; this.state.lean = 0;
      this.stickEl.classList.remove('active');
    }
    if (e.pointerId === this.popId) {
      this.popId = null; this.state.load = false; this.state.rotate = 0; this.state.flip = 0;
      this.windLabel = ''; this.popEl.dataset.wind = '';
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
      for (const n of [1, 2, 3, 4]) if (k.has('Digit' + n)) this.keyLevel = n;
      const dir = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
      // with Space held (loading) Q/E is a wake-spin wind-up of 1–4 × 180° (keys 1–4); otherwise a surface turn
      this.state.rotate = this.state.load ? dir * this.keyLevel * 0.36 : dir;
      this.state.flip = this.state.load ? (k.has('KeyR') ? 1 : 0) - (k.has('KeyF') ? 1 : 0) : 0;
      if (this.holdIds.size === 0) { this.state.leg = k.has('KeyZ'); this.state.skiLine = k.has('KeyX'); }
    }
  }

  vibrate(ms: number) { if (this.settings.haptics && 'vibrate' in navigator) try { navigator.vibrate(ms); } catch { /* ignore */ } }
}
