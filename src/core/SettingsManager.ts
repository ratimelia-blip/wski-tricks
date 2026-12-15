import { ROPE } from '../config';
import type { CameraMode } from '../render/CameraController';

export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  speedKmh: number; ropeLength: number; wakeScale: number;
  difficulty: 'normal' | 'pro';
  camera: CameraMode; cameraDistance: number;
  quality: Quality;
  sensitivity: number; joystickRadius: number; leftHanded: boolean; haptics: boolean;
  debug: boolean;
  mode: 'free' | 'competition' | 'training';
  sound: boolean; music: boolean; lake: 'day' | 'evening'; vest: string; ski: string; tutorialSeen: boolean;
  bestScore: number;
}

const KEY = 'wski-tricks.settings.v1';
export const DEFAULT_SETTINGS: Settings = {
  speedKmh: 29, ropeLength: ROPE.defaultLength, wakeScale: 1,
  difficulty: 'normal', camera: 'skier', cameraDistance: 1, quality: 'medium',
  sensitivity: 1, joystickRadius: 64, leftHanded: false, haptics: true, debug: false, mode: 'free', bestScore: 0, sound: true, music: true, lake: 'day', vest: '#d43a2f', ski: '#f2c230', tutorialSeen: false,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch { /* storage unavailable or corrupt → defaults */ }
  return { ...DEFAULT_SETTINGS, quality: guessQuality() };
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

function guessQuality(): Quality {
  const mem = (navigator as any).deviceMemory as number | undefined;
  const cores = navigator.hardwareConcurrency || 4;
  if ((mem !== undefined && mem <= 3) || cores <= 4) return 'low';
  if (cores >= 8 && (mem === undefined || mem >= 6)) return 'high';
  return 'medium';
}
