import { describe, it, expect } from 'vitest';
import { scoreRun, ScoredInput } from '../src/tricks/TrickScoringSystem';

let t = 0;
const tr = (code: string, direction: 'left' | 'right', credited = true, pass: 1 | 2 = 1, time?: number): ScoredInput =>
  ({ pass, code, direction, credited, completeTime: time ?? (t += 1.5) });
const labels = (r: ReturnType<typeof scoreRun>) => r.passes.flatMap((p) => p.tricks).map((x) => `${x.label}:${x.status}:${x.points}`);

describe('Official scoring (IWWF 2026 Rule 9) — expected vs actual', () => {
  it('9.21h example: S, RS(no credit), RS(credit) → S 40 + RS 40', () => {
    t = 0; const r = scoreRun([tr('S', 'right'), tr('S', 'left', false), tr('S', 'left')]);
    expect(r.total).toBe(80);
  });
  it('9.21h example: B, F, R(nc), R(nc), R, R → 4 × 60', () => {
    t = 0; const r = scoreRun([tr('B', 'right'), tr('F', 'right'), tr('B', 'left', false), tr('F', 'left', false), tr('B', 'left'), tr('F', 'left')]);
    expect(r.total).toBe(240);
  });
  it('basic then reverse (opposite direction, next trick) → both scored', () => {
    t = 0; const r = scoreRun([tr('WO', 'right'), tr('WO', 'left')]);
    expect(r.total).toBe(300);
    expect(labels(r)).toEqual(['WO:basic:150', 'RWO:reverse:150']);
  });
  it('same direction twice → repeat scores 0 (9.21a)', () => {
    t = 0; const r = scoreRun([tr('WO', 'right'), tr('WO', 'right')]);
    expect(r.total).toBe(150);
  });
  it('a different trick in between breaks the reverse (not immediately after)', () => {
    t = 0; const r = scoreRun([tr('WO', 'right'), tr('W5B', 'right'), tr('WO', 'left')]);
    expect(r.total).toBe(150 + 310);
  });
  it('a 180 in between is allowed (9.21h)', () => {
    t = 0; const r = scoreRun([tr('WO', 'right'), tr('WB', 'left'), tr('WO', 'left')]);
    expect(r.total).toBe(150 + 80 + 150);
  });
  it('maximum-points sequence is chosen among repeats (9.19 / 9.21a)', () => {
    t = 0; const r = scoreRun([tr('WO', 'right'), tr('W5B', 'right'), tr('WO', 'left'), tr('WO', 'right')]);
    expect(r.total).toBe(310 + 300);
  });
  it('basic and reverse must be in the same pass; a repeat in pass 2 scores 0', () => {
    t = 0; const r = scoreRun([tr('WO', 'right', true, 1), tr('WO', 'left', true, 2)]);
    expect(r.total).toBe(150);
  });
  it('tricks completed after 20 s or before the entrance buoy are not scored', () => {
    const r = scoreRun([tr('WO', 'right', true, 1, -2), tr('W5B', 'right', true, 1, 19.9), tr('W7F', 'right', true, 1, 20.05)]);
    expect(r.total).toBe(310);
    expect(labels(r)).toEqual(['WO:positional:0', 'W5B:basic:310', 'W7F:out-of-time:0']);
  });
  it('maximum of six flips; the highest values are kept', () => {
    t = 0;
    const r = scoreRun([tr('BFL', 'right'), tr('BFL', 'left'), tr('FFL', 'right'), tr('FFL', 'left'), tr('BFL', 'right', true, 2), tr('BFL', 'left', true, 2),
      tr('FFL', 'right', true, 2), tr('FFL', 'left', true, 2)]);
    // best sequences: BFL+RBFL (1000) and FFL+RFFL (1600) once each → only 4 flips are not repeats
    expect(r.flipsScored).toBe(4);
    expect(r.total).toBe(2600);
  });
  it('seven different scored flips → the lowest is dropped', () => {
    t = 0;
    const codes = ['BFL', 'FFL', 'BFLB', 'BFLF', 'BFLBB', 'BFLO', 'FFLB'];
    const r = scoreRun(codes.map((c) => tr(c, 'right')));
    expect(r.flipsScored).toBe(6);
    const dropped = r.passes[0].tricks.filter((x) => x.status === 'flip-limit').map((x) => x.code);
    expect(dropped).toEqual(['BFL']); // 500 is the lowest of the seven (Nov 2026 values)
  });
  it('a not-credited attempt scores 0 and keeps its reason', () => {
    t = 0; const r = scoreRun([{ pass: 1, code: 'WO', direction: 'right', credited: false, completeTime: 3, reasons: ['pre-turn'] }]);
    expect(r.total).toBe(0);
    expect(r.passes[0].tricks[0].note).toMatch(/pre-turn/);
  });
  it('a reverse with no reverse value (e.g. LB, 1 ski) is a repeat', () => {
    t = 0; const r = scoreRun([tr('LB', 'right'), tr('LB', 'left')]);
    expect(r.total).toBe(110);
  });
});
