import { describe, it, expect } from 'vitest';
import { getTricks, findTrick, trickValue, NOV_2026_CHANGED_CODES, DEFAULT_VERSION } from '../src/rules/trickDatabase';

describe('Rule 9.22 trick database', () => {
  it('default version is the one in force since 1 Nov 2026', () => {
    expect(DEFAULT_VERSION).toBe('IWWF-2026-NOV');
  });
  it('codes are unique (TWB chart duplicate collapsed to one entry)', () => {
    const codes = getTricks().map((t) => t.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBe(81);
  });
  it('spot-checks values against the printed chart', () => {
    const v = 'IWWF-2026' as const;
    expect(trickValue('S', 2, false, v)).toBe(20);
    expect(trickValue('S', 1, true, v)).toBe(40);
    expect(trickValue('TS', 2, false, v)).toBeNull();
    expect(trickValue('5B', 1, false, v)).toBe(110);
    expect(trickValue('LB', 1, true, v)).toBeNull();
    expect(trickValue('T7F', 1, false, v)).toBe(450);
    expect(trickValue('WO', 1, false, v)).toBe(150);
    expect(trickValue('W7F', 2, false, v)).toBe(800);
    expect(trickValue('W7B', 1, false, v)).toBe(480);
    expect(trickValue('WL5LB', 1, false, v)).toBe(500);
    expect(trickValue('TWBB', 1, false, v)).toBe(330);
    expect(trickValue('TWLF', 1, false, v)).toBe(380);
    expect(trickValue('SLF', 1, false, v)).toBe(400);
    expect(trickValue('BFL', 2, false, v)).toBe(500);
    expect(trickValue('FFL5F', 1, false, v)).toBe(950);
  });
  it('applies all 13 Nov-2026 changes and nothing else', () => {
    expect(NOV_2026_CHANGED_CODES.length).toBe(13);
    expect(trickValue('W7B', 2, false)).toBe(500);
    expect(trickValue('TWLF', 1, false)).toBe(400);
    expect(trickValue('TWLF', 1, true)).toBeNull();
    expect(trickValue('FFLBB', 1, true)).toBe(1050);
    expect(trickValue('FFLSL5F', 1, false)).toBe(1150);
    const a = getTricks('IWWF-2026'), b = getTricks('IWWF-2026-NOV');
    const diff = a.filter((t, i) => JSON.stringify(t.oneSki) + JSON.stringify(t.twoSkis) !== JSON.stringify(b[i].oneSki) + JSON.stringify(b[i].twoSkis));
    expect(diff.map((t) => t.code).sort()).toEqual([...NOV_2026_CHANGED_CODES].sort());
  });
  it('flips are numbered 52–69 and flagged', () => {
    const flips = getTricks().filter((t) => t.category === 'flip');
    expect(flips.length).toBe(17);
    expect(flips.every((t) => t.flip)).toBe(true);
  });
  it('accepts official substitutions (OB, WTB, T7)', () => {
    expect(findTrick('OB')?.code).toBe('BB');
    expect(findTrick('WTB')?.code).toBe('TWB');
    expect(findTrick('T7')?.code).toBe('T7F');
  });
});
