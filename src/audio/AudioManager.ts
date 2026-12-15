/**
 * Synthesised sound (WebAudio, no audio files): every sound is driven by simulation values —
 * engine pitch from boat speed and distance, water hiss from ski speed/spray, splashes from
 * landings/falls, chimes from the trick verdicts, beeps from the pass clock.
 * Starts only after a user gesture (browser autoplay rules).
 */
export class AudioManager {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private engGain!: GainNode; private eng1!: OscillatorNode; private eng2!: OscillatorNode; private engFilter!: BiquadFilterNode;
  private hissGain!: GainNode; private hissFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private musicGain!: GainNode; private musicTimer = 0;
  enabled = true; music = true;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const C = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      this.ctx = new C();
    } catch { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.8 : 0; this.master.connect(c.destination);
    // engine: two detuned saws through a low-pass
    this.engFilter = c.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 600;
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    this.eng1 = c.createOscillator(); this.eng1.type = 'sawtooth';
    this.eng2 = c.createOscillator(); this.eng2.type = 'sawtooth'; this.eng2.detune.value = 18;
    this.eng1.connect(this.engFilter); this.eng2.connect(this.engFilter); this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
    this.eng1.start(); this.eng2.start();
    // water: looping noise through a band-pass
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    this.hissFilter = c.createBiquadFilter(); this.hissFilter.type = 'bandpass'; this.hissFilter.frequency.value = 2200; this.hissFilter.Q.value = 0.7;
    this.hissGain = c.createGain(); this.hissGain.gain.value = 0;
    src.connect(this.hissFilter); this.hissFilter.connect(this.hissGain); this.hissGain.connect(this.master); src.start();
    this.musicGain = c.createGain(); this.musicGain.gain.value = 0; this.musicGain.connect(this.master);
  }

  setEnabled(on: boolean) { this.enabled = on; if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05); }

  /** per frame: boat speed (m/s), camera→boat distance (m), ski speed (m/s), spray 0..2, airborne */
  update(boatSpeed: number, boatDist: number, skiSpeed: number, spray: number, airborne: boolean, running: boolean) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime;
    const f = 38 + boatSpeed * 5.5;
    this.eng1.frequency.setTargetAtTime(f, t, 0.1); this.eng2.frequency.setTargetAtTime(f * 1.5, t, 0.1);
    this.engFilter.frequency.setTargetAtTime(300 + boatSpeed * 60, t, 0.1);
    this.engGain.gain.setTargetAtTime(running ? 0.16 / (1 + boatDist / 12) : 0, t, 0.15);
    const hiss = running && !airborne ? Math.min(0.22, 0.02 + skiSpeed * 0.008 + spray * 0.06) : 0;
    this.hissGain.gain.setTargetAtTime(hiss, t, 0.06);
    this.hissFilter.frequency.setTargetAtTime(1500 + spray * 1800, t, 0.1);
  }

  /** noise burst — splash (strength 0..1) */
  splash(strength: number) {
    const c = this.ctx; if (!c) return;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 + 1500 * strength;
    const g = c.createGain(); const t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * strength + 0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25 + 0.4 * strength);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + 0.8);
  }

  tone(freqs: number[], dur = 0.14, type: OscillatorType = 'sine', vol = 0.12) {
    const c = this.ctx; if (!c) return;
    let t = c.currentTime;
    for (const fr of freqs) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = fr;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02); t += dur * 0.8;
    }
  }
  credited() { this.tone([660, 880, 1320], 0.12); }
  rejected() { this.tone([330, 247], 0.16, 'triangle', 0.08); }
  beep(high = false) { this.tone([high ? 1320 : 880], 0.12, 'square', 0.05); }

  /** quiet arpeggio while the menu is open */
  setMenuMusic(on: boolean) {
    const c = this.ctx; if (!c) return;
    this.musicGain.gain.setTargetAtTime(on && this.music ? 0.05 : 0, c.currentTime, 0.4);
    if (on && this.music && !this.musicTimer) {
      const notes = [220, 277, 330, 415, 330, 277, 247, 311, 370, 494, 370, 311];
      let i = 0;
      this.musicTimer = window.setInterval(() => {
        if (!this.ctx) return;
        const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = notes[i++ % notes.length];
        const g = this.ctx.createGain(); const t = this.ctx.currentTime;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + 0.55);
      }, 260);
    } else if (!on && this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = 0; }
  }
}
