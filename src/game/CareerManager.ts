import type { TrickAttempt } from '../tricks/TrickRecognitionEngine';
import type { RunResult } from '../tricks/TrickScoringSystem';

/**
 * Career progression (Beginner → Elite), challenges, player statistics and a local leaderboard.
 * Everything is measured from recognised tricks and scored runs; stored in localStorage (try/catch).
 */
export interface Challenge { id: string; text: string; test: (e: CareerEvent) => boolean }
export type CareerEvent =
  | { kind: 'trick'; a: TrickAttempt }
  | { kind: 'run'; r: RunResult; fellInPass: boolean[]; speed: number; place: number }
  | { kind: 'clean-ride'; seconds: number };

export const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Professional', 'Elite'] as const;
const hasCode = (e: CareerEvent, pred: (c: string) => boolean) => e.kind === 'trick' && !!e.a.credited && !!e.a.code && pred(e.a.code);
const runTotal = (e: CareerEvent, n: number) => e.kind === 'run' && e.r.total >= n;

export const CHALLENGES: Challenge[][] = [
  [
    { id: 'b-180', text: 'Complete a surface 180 (B)', test: (e) => hasCode(e, (c) => c === 'B') },
    { id: 'b-ss', text: 'Complete a side slide (S)', test: (e) => hasCode(e, (c) => c === 'S') },
    { id: 'b-360', text: 'Complete a surface 360 (O)', test: (e) => hasCode(e, (c) => c === 'O') },
    { id: 'b-ride', text: 'Ski 20 seconds without falling', test: (e) => e.kind === 'clean-ride' && e.seconds >= 20 },
  ],
  [
    { id: 'i-wb', text: 'Complete a wake 180 (WB)', test: (e) => hasCode(e, (c) => c === 'WB') },
    { id: 'i-wo', text: 'Complete a wake 360 (WO)', test: (e) => hasCode(e, (c) => c === 'WO') },
    { id: 'i-toe', text: 'Complete any toe-hold trick', test: (e) => hasCode(e, (c) => c.startsWith('T')) },
    { id: 'i-300', text: 'Score 300 in a competition', test: (e) => runTotal(e, 300) },
  ],
  [
    { id: 'a-w5b', text: 'Complete a W5B', test: (e) => hasCode(e, (c) => c === 'W5B') },
    { id: 'a-step', text: 'Complete a wake stepover (WL…)', test: (e) => hasCode(e, (c) => c.startsWith('WL')) },
    { id: 'a-rev', text: 'Score a trick and its reverse in one competition pass', test: (e) => e.kind === 'run' && e.r.passes.some((p) => p.tricks.some((t) => t.status === 'reverse')) },
    { id: 'a-1000', text: 'Score 1000 in a competition', test: (e) => runTotal(e, 1000) },
  ],
  [
    { id: 'p-bfl', text: 'Land a back flip (BFL)', test: (e) => hasCode(e, (c) => c === 'BFL') },
    { id: 'p-sl', text: 'Complete a ski-line trick (SL…)', test: (e) => hasCode(e, (c) => c.startsWith('SL')) },
    { id: 'p-two', text: 'Complete a toe wake 360 (TWO)', test: (e) => hasCode(e, (c) => c === 'TWO') },
    { id: 'p-2000', text: 'Score 2000 in a competition', test: (e) => runTotal(e, 2000) },
  ],
  [
    { id: 'e-ffl', text: 'Land a front flip (FFL)', test: (e) => hasCode(e, (c) => c === 'FFL') },
    { id: 'e-twist', text: 'Land a twisting flip (BFLB, BFLO, FFLB…)', test: (e) => hasCode(e, (c) => /^(BFL|FFL).+/.test(c) && !c.includes('SL')) },
    { id: 'e-w7f', text: 'Complete a W7F', test: (e) => hasCode(e, (c) => c === 'W7F') },
    { id: 'e-win', text: 'Win a competition at 32 km/h or faster (simulated field)', test: (e) => e.kind === 'run' && e.place === 1 && e.speed >= 32 },
  ],
];

/** Unlocks per level reached (index = level). */
export const UNLOCKS = [
  { lake: 'day', vests: ['#d43a2f'], skis: ['#f2c230'] },
  { lake: 'day', vests: ['#2f6fd4'], skis: ['#ffffff'] },
  { lake: 'evening', vests: ['#2fae5a'], skis: ['#ff5ea8'] },
  { lake: 'evening', vests: ['#111418'], skis: ['#47d1ff'] },
  { lake: 'evening', vests: ['#f2c230'], skis: ['#1a1a1a'] },
];

export interface Stats {
  tricks: number; credited: number; failed: number; runs: number; bestScore: number; bestPass: number; totalScore: number; wins: number;
  perTrick: Record<string, number>; leaderboard: { score: number; speed: number; date: string }[];
}
const EMPTY: Stats = { tricks: 0, credited: 0, failed: 0, runs: 0, bestScore: 0, bestPass: 0, totalScore: 0, wins: 0, perTrick: {}, leaderboard: [] };
const KEY = 'wski-tricks.career.v1';

export class CareerManager {
  done = new Set<string>();
  stats: Stats = structuredClone(EMPTY);
  onComplete?: (c: Challenge) => void;
  onLevelUp?: (level: number) => void;

  constructor() { this.load(); }

  get level() { let l = 0; while (l < CHALLENGES.length - 1 && CHALLENGES[l].every((c) => this.done.has(c.id))) l++; return l; }
  /** everything unlocked up to and including the current level */
  unlocked() { const out = { lakes: new Set<string>(), vests: [] as string[], skis: [] as string[] }; for (let i = 0; i <= this.level; i++) { out.lakes.add(UNLOCKS[i].lake); out.vests.push(...UNLOCKS[i].vests); out.skis.push(...UNLOCKS[i].skis); } return out; }

  record(e: CareerEvent) {
    const before = this.level;
    if (e.kind === 'trick' && !e.a.quiet) {
      this.stats.tricks++;
      if (e.a.credited) { this.stats.credited++; if (e.a.code) this.stats.perTrick[e.a.code] = (this.stats.perTrick[e.a.code] ?? 0) + 1; }
      else this.stats.failed++;
    }
    if (e.kind === 'run') {
      this.stats.runs++; this.stats.totalScore += e.r.total;
      this.stats.bestScore = Math.max(this.stats.bestScore, e.r.total);
      this.stats.bestPass = Math.max(this.stats.bestPass, ...e.r.passes.map((p) => p.points));
      if (e.place === 1) this.stats.wins++;
      this.stats.leaderboard.push({ score: e.r.total, speed: e.speed, date: new Date().toLocaleDateString() });
      this.stats.leaderboard.sort((a, b) => b.score - a.score); this.stats.leaderboard = this.stats.leaderboard.slice(0, 10);
    }
    // challenges of every level up to the current one can be completed (in order of levels)
    for (let l = 0; l <= this.level; l++) for (const c of CHALLENGES[l]) if (!this.done.has(c.id) && c.test(e)) { this.done.add(c.id); this.onComplete?.(c); }
    if (this.level > before) this.onLevelUp?.(this.level);
    this.save();
  }

  get successRate() { return this.stats.tricks ? this.stats.credited / this.stats.tricks : 0; }
  get averageScore() { return this.stats.runs ? this.stats.totalScore / this.stats.runs : 0; }

  private load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { const d = JSON.parse(raw); this.done = new Set(d.done ?? []); this.stats = { ...structuredClone(EMPTY), ...(d.stats ?? {}) }; } } catch { /* fresh */ }
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify({ done: [...this.done], stats: this.stats })); } catch { /* ignore */ } }
  reset() { this.done.clear(); this.stats = structuredClone(EMPTY); this.save(); }
}
