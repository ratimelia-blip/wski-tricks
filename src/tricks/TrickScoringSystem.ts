import { findTrick, DEFAULT_VERSION, RulebookVersion, TrickDef } from '../rules/trickDatabase';

/**
 * Official trick-run scoring (IWWF 2026 Rule 9), separate from recognition.
 * Input: what the recognition engine measured. Output: per-attempt status + pass/total scores + a log.
 *
 *  9.07  tricks completed before the entrance buoy are positional (not scored)
 *  9.08/9.15/9.17a  only tricks completed within the 20 s pass are scored
 *  9.16/9.17b  executed trick must end in skiing position; a fall as a result cancels it (recogniser)
 *  9.19  basic and reverse must be in the same pass; the sequence giving maximum points is used;
 *        max 6 flips per skier turn
 *  9.21a one trick + its reverse per trick number (2 skis / 1 ski separately); repeats score 0,
 *        only the higher-scoring sequence of a repeated trick counts
 *  9.21h reverse = same trick, opposite direction, immediately after the basic; any 180° turn may
 *        come between; failed attempts in between don't disallow it; if the basic wasn't credited a
 *        credited reverse becomes the basic; #12 reverse limited to 540 but may follow a 540 or 720
 */
export interface ScoredInput {
  pass: 1 | 2;
  code: string | null;
  direction: 'left' | 'right' | null;
  credited: boolean; // execution credited by the recogniser (rotation, landing, recovery…)
  completeTime: number; // seconds since the pass started (negative = before the entrance buoy)
  reasons?: string[];
}

export type Status = 'basic' | 'reverse' | 'repeat' | 'not-credited' | 'out-of-time' | 'positional' | 'flip-limit' | 'not-in-chart' | 'no-reverse-value';

export interface ScoredTrick extends ScoredInput { idx: number; status: Status; points: number; label: string; note: string }

export interface PassResult { pass: 1 | 2; points: number; tricks: ScoredTrick[] }
export interface RunResult { passes: PassResult[]; total: number; flipsScored: number; log: string[]; best: ScoredTrick | null }

export const PASS_SECONDS = 20;
const ONE_EIGHTIES = new Set(['B', 'F', 'WB', 'WF', 'TB', 'TF', 'TWB', 'TWF', 'LB', 'LF', 'WLB', 'WLF', 'TWLB', 'TWLF', 'SLB', 'SLF']);

export function scoreRun(input: ScoredInput[], skis: 1 | 2 = 1, version: RulebookVersion = DEFAULT_VERSION): RunResult {
  const log: string[] = [];
  const items: ScoredTrick[] = input.map((t, idx) => ({ ...t, idx, status: 'not-credited', points: 0, label: t.code ?? '—', note: '' }));
  const def = (c: string | null): TrickDef | undefined => (c ? findTrick(c, version) : undefined);
  const val = (d: TrickDef, rev: boolean) => { const v = skis === 1 ? d.oneSki : d.twoSkis; return rev ? v.rev : v.bas; };

  // 1) timing / credit / chart filters
  const eligible: ScoredTrick[] = [];
  for (const it of items) {
    if (!it.credited) { it.status = 'not-credited'; it.note = (it.reasons ?? []).join('; ') || 'not credited'; continue; }
    if (it.completeTime < 0) { it.status = 'positional'; it.note = 'completed before the entrance buoy (9.07)'; continue; }
    if (it.completeTime > PASS_SECONDS) { it.status = 'out-of-time'; it.note = 'completed after the 20 s pass (9.17a)'; continue; }
    const d = def(it.code);
    if (!d || val(d, false) === null) { it.status = 'not-in-chart'; it.note = `${it.code} has no ${skis}-ski value in 9.22`; continue; }
    eligible.push(it);
  }

  // 2) group by trick number (9.21a) and pick the best basic(+reverse) sequence per number (9.19)
  const keyOf = (it: ScoredTrick) => { const d = def(it.code)!; return d.no ?? d.code; };
  const groups = new Map<string, ScoredTrick[]>();
  for (const it of eligible) { const k = keyOf(it); if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(it); }

  const passItems = (p: number) => items.filter((x) => x.pass === p);
  /** may `rev` be the reverse of `bas`? (same pass, opposite direction, immediately after) */
  const reverseOk = (bas: ScoredTrick, rev: ScoredTrick): boolean => {
    if (rev.pass !== bas.pass || rev.idx <= bas.idx) return false;
    if (!bas.direction || !rev.direction || bas.direction === rev.direction) return false;
    const sameTrick = rev.code === bas.code || (keyOf(bas) === '12' && rev.code === 'T5B'); // 9.21h #12 special
    if (!sameTrick) return false;
    // everything between must be a 180° turn or a trick that wasn't credited (9.21h)
    const between = passItems(bas.pass).filter((x) => x.idx > bas.idx && x.idx < rev.idx);
    return between.every((x) => !x.credited || ONE_EIGHTIES.has(x.code ?? ''));
  };

  for (const [k, occ] of groups) {
    let best: { b: ScoredTrick; r: ScoredTrick | null; pts: number } | null = null;
    for (const b of occ) {
      const vb = val(def(b.code)!, false) ?? 0;
      // first eligible reverse after this basic
      const r = occ.find((x) => x !== b && reverseOk(b, x) && val(def(x.code)!, true) !== null) ?? null;
      const pts = vb + (r ? val(def(r.code)!, true) ?? 0 : 0);
      if (!best || pts > best.pts) best = { b, r, pts };
    }
    for (const it of occ) {
      if (it === best!.b) { it.status = 'basic'; it.points = val(def(it.code)!, false) ?? 0; it.label = it.code!; }
      else if (it === best!.r) { it.status = 'reverse'; it.points = val(def(it.code)!, true) ?? 0; it.label = 'R' + it.code; }
      else { it.status = 'repeat'; it.note = `repeat of trick #${k} — only one basic and one reverse per number (9.21a)`; }
    }
    log.push(`#${k}: best sequence ${best!.b.code}${best!.r ? ' + R' + best!.r.code : ''} = ${best!.pts}`);
  }

  // 3) six-flip limit over the whole turn, keeping the highest values (9.19 / 9.21g)
  const flips = items.filter((x) => (x.status === 'basic' || x.status === 'reverse') && def(x.code)?.category === 'flip');
  if (flips.length > 6) {
    const keep = new Set([...flips].sort((a, b) => b.points - a.points || a.idx - b.idx).slice(0, 6));
    for (const f of flips) if (!keep.has(f)) { log.push(`flip limit: ${f.label} not scored`); f.status = 'flip-limit'; f.points = 0; f.note = 'more than six flips (9.19)'; }
  }
  const flipsScored = Math.min(6, flips.length);

  const passes: PassResult[] = ([1, 2] as const).map((p) => {
    const tricks = items.filter((x) => x.pass === p);
    return { pass: p, points: tricks.reduce((a, x) => a + x.points, 0), tricks };
  });
  const total = passes[0].points + passes[1].points;
  const best = items.filter((x) => x.points > 0).sort((a, b) => b.points - a.points)[0] ?? null;
  for (const it of items) log.push(`P${it.pass} t=${it.completeTime.toFixed(2)} ${it.label} ${it.direction ?? ''} → ${it.status} ${it.points}${it.note ? ' (' + it.note + ')' : ''}`);
  return { passes, total, flipsScored, log, best };
}
