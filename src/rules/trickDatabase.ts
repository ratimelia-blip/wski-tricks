/**
 * IWWF World Waterski Rules 2026 — Rule 9.22 Trick Value Chart, transcribed from the official PDF
 * (IWWF-World-Waterski-Rules-2026-FINAL.pdf, pages 44–46).
 *
 * Two value sets exist in that rulebook:
 *  - 'IWWF-2026'      : main chart (9.22)
 *  - 'IWWF-2026-NOV'  : same chart with the 13 values the rulebook says become effective 1 Nov 2026
 * Default = 'IWWF-2026-NOV' (in force since 1 Nov 2026).
 *
 * null value = "-" in the chart (trick not available in that configuration).
 * `chartText` is the description exactly as printed; `rotation`, `from`, `to` are parsed from it,
 * inheriting the rotation of the row above where the chart prints only "B-F" (documented convention).
 * Anything not printed in the chart is flagged in `note` and in RULEBOOK_ANOMALIES — nothing invented.
 */
export type Category = 'surface' | 'wake' | 'flip';
export type Hold = 'hand' | 'toe';
export type Facing = 'F' | 'B';
export type Values = { bas: number | null; rev: number | null };

export interface TrickDef {
  no: string | null; // official trick number (null where the chart prints none)
  code: string;
  altCodes?: string[];
  chartText: string;
  category: Category;
  hold: Hold;
  rotation: number; // degrees of body/ski yaw rotation (0 for side slide / pure flips)
  from?: Facing; to?: Facing;
  stepover?: boolean; doubleStepover?: boolean; skiLine?: boolean; sideSlide?: boolean;
  flip?: 'back' | 'front';
  handToHand?: boolean; // flips ≥540: must be hand-to-hand (9.21g / chart footnote)
  twoSkis: Values; oneSki: Values;
  ruleRef: string;
  note?: string;
}

export type RulebookVersion = 'IWWF-2026' | 'IWWF-2026-NOV';
export const DEFAULT_VERSION: RulebookVersion = 'IWWF-2026-NOV';
export const RULEBOOK_SOURCE = 'IWWF World Waterski Rules 2026 (FINAL), Rule 9.22, pp. 44–46';

const v = (a: number | null, b: number | null, c: number | null, d: number | null) => ({ twoSkis: { bas: a, rev: b }, oneSki: { bas: c, rev: d } });
const _ = null;
const R = 'IWWF 2026 Rule 9.22';

const BASE: TrickDef[] = [
  // ---------------- SURFACE TURNS ----------------
  { no: '1', code: 'S', altCodes: ['SS'], chartText: 'Side Slide', category: 'surface', hold: 'hand', rotation: 0, sideSlide: true, ...v(20, 20, 40, 40), ruleRef: R + ', 9.21c' },
  { no: '2', code: 'TS', altCodes: ['WTS'], chartText: 'Toehold side slide', category: 'surface', hold: 'toe', rotation: 0, sideSlide: true, ...v(_, _, 130, 130), ruleRef: R + ', 9.21c' },
  { no: '3', code: 'B', chartText: '180 F-B', category: 'surface', hold: 'hand', rotation: 180, from: 'F', to: 'B', ...v(30, 30, 60, 60), ruleRef: R },
  { no: '4', code: 'F', chartText: 'B-F', category: 'surface', hold: 'hand', rotation: 180, from: 'B', to: 'F', ...v(30, 30, 60, 60), ruleRef: R },
  { no: '5a', code: 'O', chartText: '360 F-F', category: 'surface', hold: 'hand', rotation: 360, from: 'F', to: 'F', ...v(40, 40, 90, 90), ruleRef: R, note: 'Chart prints the code as the digit "0"; read as letter O (cf. TO, WO).' },
  { no: '5b', code: 'BB', altCodes: ['OB'], chartText: 'B-B', category: 'surface', hold: 'hand', rotation: 360, from: 'B', to: 'B', ...v(40, 40, 90, 90), ruleRef: R },
  { no: '5c', code: '5B', chartText: '540 F-B', category: 'surface', hold: 'hand', rotation: 540, from: 'F', to: 'B', ...v(50, 50, 110, 110), ruleRef: R },
  { no: '5d', code: '5F', chartText: 'B-F', category: 'surface', hold: 'hand', rotation: 540, from: 'B', to: 'F', ...v(50, 50, 110, 110), ruleRef: R },
  { no: '5e', code: '7F', chartText: '720 F-F', category: 'surface', hold: 'hand', rotation: 720, from: 'F', to: 'F', ...v(60, 60, 130, 130), ruleRef: R },
  { no: '5f', code: '7B', chartText: 'B-B', category: 'surface', hold: 'hand', rotation: 720, from: 'B', to: 'B', ...v(60, 60, 130, 130), ruleRef: R },
  { no: '6', code: 'LB', chartText: '180 F-B Stepover', category: 'surface', hold: 'hand', rotation: 180, from: 'F', to: 'B', stepover: true, ...v(70, 70, 110, _), ruleRef: R + ', 9.21e' },
  { no: '7', code: 'LF', chartText: 'B-F Stepover', category: 'surface', hold: 'hand', rotation: 180, from: 'B', to: 'F', stepover: true, ...v(70, 70, 110, _), ruleRef: R + ', 9.21e' },
  { no: '8', code: 'TB', chartText: '180 F-B Toehold', category: 'surface', hold: 'toe', rotation: 180, from: 'F', to: 'B', ...v(_, _, 100, 100), ruleRef: R },
  { no: '9', code: 'TF', chartText: 'B-F Toehold', category: 'surface', hold: 'toe', rotation: 180, from: 'B', to: 'F', ...v(_, _, 100, 100), ruleRef: R },
  { no: '10', code: 'TO', chartText: '360 F-F Toehold', category: 'surface', hold: 'toe', rotation: 360, from: 'F', to: 'F', ...v(_, _, 200, 200), ruleRef: R },
  { no: '11', code: 'TBB', altCodes: ['TOB'], chartText: 'B-B Toehold', category: 'surface', hold: 'toe', rotation: 360, from: 'B', to: 'B', ...v(_, _, 200, 200), ruleRef: R },
  { no: '12', code: 'T5B', chartText: '540 F-B Toehold', category: 'surface', hold: 'toe', rotation: 540, from: 'F', to: 'B', ...v(_, _, 350, 350), ruleRef: R + ', 9.21h' },
  { no: '12', code: 'T7F', altCodes: ['T7'], chartText: '720 F-F Toehold', category: 'surface', hold: 'toe', rotation: 720, from: 'F', to: 'F', ...v(_, _, 450, _), ruleRef: R + ', substitution f', note: 'Chart prints no number; placed under #12 per substitution "T7 for T7F in #12" and 9.21h.' },
  { no: '13', code: 'T5F', chartText: '540 B-F Toehold', category: 'surface', hold: 'toe', rotation: 540, from: 'B', to: 'F', ...v(_, _, 350, _), ruleRef: R },

  // ---------------- WAKE TURNS (hand) ----------------
  { no: '14', code: 'WB', chartText: '180 F-B', category: 'wake', hold: 'hand', rotation: 180, from: 'F', to: 'B', ...v(50, 50, 80, 80), ruleRef: R + ', 9.21d' },
  { no: '15', code: 'WF', chartText: 'B-F', category: 'wake', hold: 'hand', rotation: 180, from: 'B', to: 'F', ...v(50, 50, 80, 80), ruleRef: R + ', 9.21d' },
  { no: '16', code: 'WO', chartText: '360 F-F', category: 'wake', hold: 'hand', rotation: 360, from: 'F', to: 'F', ...v(110, 110, 150, 150), ruleRef: R + ', 9.21d' },
  { no: '17', code: 'WBB', altCodes: ['WOB'], chartText: 'B-B', category: 'wake', hold: 'hand', rotation: 360, from: 'B', to: 'B', ...v(110, 110, 150, 150), ruleRef: R + ', 9.21d' },
  { no: '18', code: 'W5B', chartText: '540 F-B', category: 'wake', hold: 'hand', rotation: 540, from: 'F', to: 'B', ...v(310, 310, 310, 310), ruleRef: R + ', 9.21d' },
  { no: '19', code: 'W5F', chartText: 'B-F', category: 'wake', hold: 'hand', rotation: 540, from: 'B', to: 'F', ...v(310, 310, 310, 310), ruleRef: R + ', 9.21d' },
  { no: '20', code: 'W7F', chartText: '720 F-F', category: 'wake', hold: 'hand', rotation: 720, from: 'F', to: 'F', ...v(800, 800, 800, 800), ruleRef: R + ', 9.21d' },
  { no: '21', code: 'W7B', chartText: 'B-B', category: 'wake', hold: 'hand', rotation: 720, from: 'B', to: 'B', ...v(480, 480, 480, 480), ruleRef: R + ', 9.21d' },
  { no: '22', code: 'W9B', chartText: '900 F-B', category: 'wake', hold: 'hand', rotation: 900, from: 'F', to: 'B', ...v(850, 850, 850, 850), ruleRef: R + ', 9.21d' },
  { no: null, code: 'W9F', chartText: 'B-F', category: 'wake', hold: 'hand', rotation: 900, from: 'B', to: 'F', ...v(850, 850, 850, 850), ruleRef: R + ', 9.21d', note: 'Chart prints no trick number.' },
  { no: '23', code: 'WLB', chartText: '180 F-B Stepover', category: 'wake', hold: 'hand', rotation: 180, from: 'F', to: 'B', stepover: true, ...v(110, 110, 160, _), ruleRef: R + ', 9.21e' },
  { no: '24', code: 'WLF', chartText: 'B-F Stepover', category: 'wake', hold: 'hand', rotation: 180, from: 'B', to: 'F', stepover: true, ...v(110, 110, 160, _), ruleRef: R + ', 9.21e' },
  { no: '25', code: 'WLO', chartText: '360 F-F Stepover', category: 'wake', hold: 'hand', rotation: 360, from: 'F', to: 'F', stepover: true, ...v(200, 200, 260, 260), ruleRef: R + ', 9.21e' },
  { no: '26', code: 'WLBB', altCodes: ['WLOB'], chartText: 'B-B Stepover', category: 'wake', hold: 'hand', rotation: 360, from: 'B', to: 'B', stepover: true, ...v(200, 200, 260, 260), ruleRef: R + ', 9.21e' },
  { no: '27', code: 'WL5B', chartText: '540 F-B Stepover', category: 'wake', hold: 'hand', rotation: 540, from: 'F', to: 'B', stepover: true, ...v(300, 300, 420, 420), ruleRef: R + ', 9.21e/h' },
  { no: '27', code: 'WL5LB', chartText: 'F-B Double Stepover', category: 'wake', hold: 'hand', rotation: 540, from: 'F', to: 'B', stepover: true, doubleStepover: true, ...v(_, _, 500, 500), ruleRef: R + ', 9.21e/h', note: 'Chart prints no number; 9.21h groups WL5/WL5L/WL7 under #27 and #28.' },
  { no: '27a', code: 'WL7F', chartText: '720 F-F Stepover', category: 'wake', hold: 'hand', rotation: 720, from: 'F', to: 'F', stepover: true, ...v(700, 700, 700, 700), ruleRef: R + ', 9.21e' },
  { no: '27b', code: 'WL9B', chartText: '900 F-B Stepover', category: 'wake', hold: 'hand', rotation: 900, from: 'F', to: 'B', stepover: true, ...v(800, 800, 800, 800), ruleRef: R + ', 9.21e' },
  { no: '28', code: 'WL5F', chartText: '540 B-F Stepover', category: 'wake', hold: 'hand', rotation: 540, from: 'B', to: 'F', stepover: true, ...v(300, 300, 420, 420), ruleRef: R + ', 9.21e/h' },
  { no: '28', code: 'WL5LF', chartText: 'B-F Double Stepover', category: 'wake', hold: 'hand', rotation: 540, from: 'B', to: 'F', stepover: true, doubleStepover: true, ...v(_, _, 500, 500), ruleRef: R + ', 9.21e/h', note: 'Chart prints no number; 9.21h groups WL5/WL5L/WL7 under #27 and #28.' },
  { no: null, code: 'WL7B', chartText: '720 B-B Stepover', category: 'wake', hold: 'hand', rotation: 720, from: 'B', to: 'B', stepover: true, ...v(550, 550, 550, 550), ruleRef: R + ', 9.21e', note: 'Chart prints no trick number (9.21h mentions WL7 under #27/#28 — ambiguous).' },
  { no: '28a', code: 'WL9F', chartText: '900 B-F Stepover', category: 'wake', hold: 'hand', rotation: 900, from: 'B', to: 'F', stepover: true, ...v(800, 800, 800, 800), ruleRef: R + ', 9.21e' },

  // ---------------- WAKE TURNS (toehold) ----------------
  { no: '29', code: 'TWB', altCodes: ['WTB'], chartText: '180 F-B Toehold', category: 'wake', hold: 'toe', rotation: 180, from: 'F', to: 'B', ...v(_, _, 150, 150), ruleRef: R, note: 'Row printed twice in the chart (identical values).' },
  { no: '30', code: 'TWF', altCodes: ['WTF'], chartText: 'B-F Toehold', category: 'wake', hold: 'toe', rotation: 180, from: 'B', to: 'F', ...v(_, _, 150, 150), ruleRef: R },
  { no: '31', code: 'TWO', chartText: '360 F-F Toehold', category: 'wake', hold: 'toe', rotation: 360, from: 'F', to: 'F', ...v(_, _, 300, 300), ruleRef: R },
  { no: '32', code: 'TWBB', altCodes: ['TWOB'], chartText: 'B-B Toehold', category: 'wake', hold: 'toe', rotation: 360, from: 'B', to: 'B', ...v(_, _, 330, 330), ruleRef: R },
  { no: '33', code: 'TW5B', chartText: '540 F-B Toehold', category: 'wake', hold: 'toe', rotation: 540, from: 'F', to: 'B', ...v(_, _, 500, 500), ruleRef: R },
  { no: '34', code: 'TW5F', chartText: 'B-F Toehold', category: 'wake', hold: 'toe', rotation: 540, from: 'B', to: 'F', ...v(_, _, 500, _), ruleRef: R },
  { no: '35', code: 'TW7F', chartText: '720 F-F Toehold', category: 'wake', hold: 'toe', rotation: 720, from: 'F', to: 'F', ...v(_, _, 650, 650), ruleRef: R },
  { no: '36', code: 'TW7B', chartText: 'B-B Toehold', category: 'wake', hold: 'toe', rotation: 720, from: 'B', to: 'B', ...v(_, _, 650, _), ruleRef: R },
  { no: '37', code: 'TWLB', chartText: '180 F-B Toehold Stepover', category: 'wake', hold: 'toe', rotation: 180, from: 'F', to: 'B', stepover: true, ...v(_, _, 320, _), ruleRef: R + ', 9.21e' },
  { no: '38', code: 'TWLF', chartText: 'B-F Toehold Stepover', category: 'wake', hold: 'toe', rotation: 180, from: 'B', to: 'F', stepover: true, ...v(_, _, 380, _), ruleRef: R + ', 9.21e' },
  { no: '39', code: 'TWLO', chartText: '360 F-F Toehold Stepover', category: 'wake', hold: 'toe', rotation: 360, from: 'F', to: 'F', stepover: true, ...v(_, _, 480, 480), ruleRef: R + ', 9.21e' },
  { no: '40', code: 'TWLBB', altCodes: ['TWLOB'], chartText: 'B-B Toehold Stepover', category: 'wake', hold: 'toe', rotation: 360, from: 'B', to: 'B', stepover: true, ...v(_, _, 480, 480), ruleRef: R + ', 9.21e' },
  { no: '41', code: 'TWL5B', chartText: '540 F-B Toehold Stepover', category: 'wake', hold: 'toe', rotation: 540, from: 'F', to: 'B', stepover: true, ...v(_, _, 600, 600), ruleRef: R + ', 9.21e' },
  { no: '42', code: 'TWL5F', chartText: 'B-F Toehold Stepover', category: 'wake', hold: 'toe', rotation: 540, from: 'B', to: 'F', stepover: true, ...v(_, _, 700, _), ruleRef: R + ', 9.21e' },
  { no: '42a', code: 'TWL7F', chartText: '720 F-F Toehold Stepover', category: 'wake', hold: 'toe', rotation: 720, from: 'F', to: 'F', stepover: true, ...v(_, _, 800, _), ruleRef: R + ', 9.21e' },

  // ---------------- WAKE TURNS (ski line) ----------------
  { no: '43', code: 'SLB', chartText: 'F-B Ski Line', category: 'wake', hold: 'hand', rotation: 180, from: 'F', to: 'B', skiLine: true, ...v(_, _, 350, 350), ruleRef: R + ', 9.21f', note: 'Rotation 180 inferred from F-B (chart prints no degree).' },
  { no: '44', code: 'SLF', chartText: 'B-F Ski Line', category: 'wake', hold: 'hand', rotation: 180, from: 'B', to: 'F', skiLine: true, ...v(_, _, 400, 400), ruleRef: R + ', 9.21f', note: 'Rotation 180 inferred from B-F (chart prints no degree).' },
  { no: '45', code: 'SLO', chartText: '360 F-F Ski Line', category: 'wake', hold: 'hand', rotation: 360, from: 'F', to: 'F', skiLine: true, ...v(_, _, 400, 400), ruleRef: R + ', 9.21f' },
  { no: '46', code: 'SLBB', chartText: 'B-B Ski Line', category: 'wake', hold: 'hand', rotation: 360, from: 'B', to: 'B', skiLine: true, ...v(_, _, 450, 450), ruleRef: R + ', 9.21f' },
  { no: '47', code: 'SL5B', chartText: '540 F-B Ski Line', category: 'wake', hold: 'hand', rotation: 540, from: 'F', to: 'B', skiLine: true, ...v(_, _, 550, 550), ruleRef: R + ', 9.21f' },
  { no: '48', code: 'SL5F', chartText: 'B-F Ski Line', category: 'wake', hold: 'hand', rotation: 540, from: 'B', to: 'F', skiLine: true, ...v(_, _, 550, 550), ruleRef: R + ', 9.21f' },
  { no: '49', code: 'SL7B', chartText: '720 B-B Ski Line', category: 'wake', hold: 'hand', rotation: 720, from: 'B', to: 'B', skiLine: true, ...v(_, _, 750, 750), ruleRef: R + ', 9.21f' },
  { no: '50', code: 'SL7F', chartText: 'F-F Ski Line', category: 'wake', hold: 'hand', rotation: 720, from: 'F', to: 'F', skiLine: true, ...v(_, _, 800, 800), ruleRef: R + ', 9.21f' },

  // ---------------- FLIPS (max 6 scored per skier turn — 9.19, 9.21g) ----------------
  { no: '52', code: 'BFL', altCodes: ['WFLIPB'], chartText: 'Backward Somersault', category: 'flip', hold: 'hand', rotation: 0, flip: 'back', ...v(500, 500, 500, 500), ruleRef: R + ', 9.21g' },
  { no: '53', code: 'BFLB', chartText: '180 Wake Flip Half Twist F-B', category: 'flip', hold: 'hand', rotation: 180, from: 'F', to: 'B', flip: 'back', ...v(_, _, 750, 750), ruleRef: R + ', 9.21g' },
  { no: '54', code: 'BFLF', chartText: '180 Wake Flip Half Twist B-F', category: 'flip', hold: 'hand', rotation: 180, from: 'B', to: 'F', flip: 'back', ...v(_, _, 550, 550), ruleRef: R + ', 9.21g' },
  { no: '55', code: 'BFLBB', chartText: '360 Wake Flip Full Twist B-B', category: 'flip', hold: 'hand', rotation: 360, from: 'B', to: 'B', flip: 'back', ...v(_, _, 800, 800), ruleRef: R + ', 9.21g' },
  { no: '56', code: 'BFLO', chartText: '360 Wake Flip Full Twist F-F', category: 'flip', hold: 'hand', rotation: 360, from: 'F', to: 'F', flip: 'back', ...v(_, _, 800, 800), ruleRef: R + ', 9.21g' },
  { no: '57', code: 'BFL5B', chartText: '540 Wake Flip Twist with 540 F-B', category: 'flip', hold: 'hand', rotation: 540, from: 'F', to: 'B', flip: 'back', handToHand: true, ...v(_, _, 900, 900), ruleRef: R + ', 9.21g' },
  { no: '58', code: 'BFL5F', chartText: '540 Wake Flip Twist with 540 B-F', category: 'flip', hold: 'hand', rotation: 540, from: 'B', to: 'F', flip: 'back', handToHand: true, ...v(_, _, 850, 850), ruleRef: R + ', 9.21g' },
  { no: '59', code: 'FFL', altCodes: ['WFLIPF'], chartText: 'Forward Somersault', category: 'flip', hold: 'hand', rotation: 0, flip: 'front', ...v(800, 800, 800, 800), ruleRef: R + ', 9.21g' },
  { no: '60', code: 'FFLB', chartText: '180 Forward Somersault with 180 F-B', category: 'flip', hold: 'hand', rotation: 180, from: 'F', to: 'B', flip: 'front', ...v(_, _, 850, 850), ruleRef: R + ', 9.21g' },
  { no: '61', code: 'FFLF', chartText: '180 Forward Somersault with 180 B-F', category: 'flip', hold: 'hand', rotation: 180, from: 'B', to: 'F', flip: 'front', ...v(_, _, 850, 850), ruleRef: R + ', 9.21g' },
  { no: '62', code: 'FFLBB', chartText: '360 Forward Somersault with 360 B-B', category: 'flip', hold: 'hand', rotation: 360, from: 'B', to: 'B', flip: 'front', ...v(_, _, 900, 900), ruleRef: R + ', 9.21g' },
  { no: '63', code: 'FFL5F', chartText: '540 Forward Somersault with 540 B-F', category: 'flip', hold: 'hand', rotation: 540, from: 'B', to: 'F', flip: 'front', handToHand: true, ...v(_, _, 950, 950), ruleRef: R + ', 9.21g' },
  { no: '65', code: 'BFLSLB', chartText: '180 Wake Flip Ski Line with 180 F-B', category: 'flip', hold: 'hand', rotation: 180, from: 'F', to: 'B', flip: 'back', skiLine: true, ...v(_, _, 850, 850), ruleRef: R + ', 9.21g' },
  { no: '66', code: 'BFLSLBB', chartText: '360 Wake Flip Ski Line with 360 B-B', category: 'flip', hold: 'hand', rotation: 360, from: 'B', to: 'B', flip: 'back', skiLine: true, ...v(_, _, 900, 900), ruleRef: R + ', 9.21g' },
  { no: '67', code: 'BFLSLO', chartText: '360 Wake Flip Ski Line with 360 F-F', category: 'flip', hold: 'hand', rotation: 360, from: 'F', to: 'F', flip: 'back', skiLine: true, ...v(_, _, 900, 900), ruleRef: R + ', 9.21g' },
  { no: '68', code: 'BFLSL5F', chartText: '540 Wake Flip Ski Line with 540 B-F', category: 'flip', hold: 'hand', rotation: 540, from: 'B', to: 'F', flip: 'back', skiLine: true, handToHand: true, ...v(_, _, 950, 950), ruleRef: R + ', 9.21g' },
  { no: '69', code: 'FFLSL5F', chartText: '540 Forward Somersault Ski Line with 540 B-F', category: 'flip', hold: 'hand', rotation: 540, from: 'B', to: 'F', flip: 'front', skiLine: true, handToHand: true, ...v(_, _, 950, 950), ruleRef: R + ', 9.21g' },
];

/** Values that change from 1 Nov 2026 (rulebook note after 9.22, p. 46). [2-ski bas, rev, 1-ski bas, rev] */
const NOV_2026_CHANGES: Record<string, [number | null, number | null, number | null, number | null]> = {
  W7B: [500, 500, 500, 500],
  TWLF: [_, _, 400, _],
  SL7F: [_, _, 900, 900],
  BFLO: [_, _, 850, 850],
  BFL5B: [_, _, 950, 950],
  BFL5F: [_, _, 900, 900],
  FFLB: [_, _, 900, 900],
  FFLBB: [_, _, 1050, 1050],
  FFL5F: [_, _, 1100, 1100],
  BFLSLBB: [_, _, 950, 950],
  BFLSLO: [_, _, 950, 950],
  BFLSL5F: [_, _, 1030, 1030],
  FFLSL5F: [_, _, 1150, 1150],
};

export const RULEBOOK_ANOMALIES: string[] = [
  'TWB (#29) row is printed twice in the 9.22 chart with identical values.',
  '#51 is referenced (9.21g "Flips are numbers 51-69"; substitution f "BB for B in #…51") but no #51 row exists in the chart.',
  '#64 does not appear in the chart.',
  'W9F, WL7B: printed without a trick number.',
  'T7F, WL5LB, WL5LF: printed without a number; placement (#12, #27, #28) derived from substitution f and 9.21h.',
  'Substitution c lists #48 (SL5F, a B-F trick) among the "OB for BB" tricks — likely meant #46 (SLBB); no OB alias added for either.',
  'Trick 5a code printed as digit "0"; treated as letter "O".',
  'BFLLB is described in 9.21g but has no row in the chart — not scoreable here.',
  'SLB/SLF chart text has no rotation degree; 180 inferred from F-B / B-F.',
  '9.23 course geometry is given only as a drawing; the text states ~230 m between entry buoys, red entrance timing buoys, green 50 m buoys.',
];

function build(version: RulebookVersion): TrickDef[] {
  return BASE.map((t) => {
    const ch = version === 'IWWF-2026-NOV' ? NOV_2026_CHANGES[t.code] : undefined;
    if (!ch) return { ...t };
    return { ...t, ...v(ch[0], ch[1], ch[2], ch[3]), ruleRef: t.ruleRef + ' (value effective 1 Nov 2026)' };
  });
}

const CACHE = new Map<RulebookVersion, TrickDef[]>();
export function getTricks(version: RulebookVersion = DEFAULT_VERSION): TrickDef[] {
  if (!CACHE.has(version)) CACHE.set(version, build(version));
  return CACHE.get(version)!;
}

export function findTrick(code: string, version: RulebookVersion = DEFAULT_VERSION): TrickDef | undefined {
  const c = code.toUpperCase();
  return getTricks(version).find((t) => t.code === c || t.altCodes?.includes(c));
}

export function trickValue(code: string, skis: 1 | 2, reverse: boolean, version: RulebookVersion = DEFAULT_VERSION): number | null {
  const t = findTrick(code, version);
  if (!t) return null;
  const vals = skis === 1 ? t.oneSki : t.twoSkis;
  return reverse ? vals.rev : vals.bas;
}

export const NOV_2026_CHANGED_CODES = Object.keys(NOV_2026_CHANGES);
