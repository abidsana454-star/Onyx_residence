/*
 * Site sound (v13): our own generated music, so there is nothing to license.
 * - Ambient bed: slow warm pad chords (Fmaj9 → Dm9 → Bbmaj7 → C6/9) through a soft low-pass and a generated reverb,
 *   with a quiet bell melody on top. Fades in/out.
 * - Click chime: a short soft bell, pitch picked from the same scale, when anything clickable is pressed.
 * Browsers only allow sound after the visitor clicks, so it starts from the "Sound" button. The choice is remembered.
 */
type Ctx = { ac: AudioContext; master: GainNode; music: GainNode; fx: GainNode; verb: ConvolverNode; timer: number | null };
let c: Ctx | null = null;
let on = false;
const listeners = new Set<(v: boolean) => void>();

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
// F major pentatonic-ish palette for the bells
const BELL = [65, 67, 69, 72, 74, 77, 79, 81, 84];
const CHORDS = [
  [41, 53, 57, 60, 64, 67], // Fmaj9
  [38, 50, 53, 57, 60, 64], // Dm9
  [46, 50, 53, 57, 62, 65], // Bbmaj7
  [36, 48, 52, 55, 57, 62], // C6/9
];

function impulse(ac: AudioContext, seconds = 3.2) {
  const len = Math.floor(ac.sampleRate * seconds);
  const b = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  return b;
}

function ensure(): Ctx | null {
  if (c) return c;
  const AC = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) as
    | typeof AudioContext
    | undefined;
  if (!AC) return null;
  const ac = new AC();
  const master = ac.createGain();
  master.gain.value = 1.5;
  master.connect(ac.destination);
  const verb = ac.createConvolver();
  verb.buffer = impulse(ac);
  const wet = ac.createGain();
  wet.gain.value = 0.55;
  verb.connect(wet).connect(master);
  const music = ac.createGain();
  music.gain.value = 0;
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1400;
  music.connect(lp);
  lp.connect(master);
  lp.connect(verb);
  const fx = ac.createGain();
  fx.gain.value = 0.5;
  fx.connect(master);
  fx.connect(verb);
  c = { ac, master, music, fx, verb, timer: null };
  return c;
}

function pad(x: Ctx, notes: number[], t: number, dur: number) {
  for (const n of notes) {
    for (const det of [-6, 6]) {
      const o = x.ac.createOscillator();
      o.type = n < 50 ? "sine" : "triangle";
      o.frequency.value = midi(n);
      o.detune.value = det;
      const g = x.ac.createGain();
      const peak = n < 50 ? 0.05 : 0.018;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 2.2);
      g.gain.setValueAtTime(peak, t + dur - 2.0);
      g.gain.linearRampToValueAtTime(0, t + dur + 1.2);
      o.connect(g).connect(x.music);
      o.start(t);
      o.stop(t + dur + 1.3);
    }
  }
}

function bell(x: Ctx, dest: AudioNode, note: number, t: number, vol: number, len = 1.6) {
  const f = midi(note);
  for (const [mult, v] of [
    [1, 1],
    [2.01, 0.25],
    [3.0, 0.08],
  ] as const) {
    const o = x.ac.createOscillator();
    o.type = "sine";
    o.frequency.value = f * mult;
    const g = x.ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len / mult);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + len + 0.1);
  }
}

function schedule(x: Ctx) {
  const BAR = 6.4; // seconds per chord: slow and calm, but the bells keep it moving
  let next = x.ac.currentTime + 0.1;
  let k = 0;
  const loop = () => {
    while (next < x.ac.currentTime + BAR * 1.5) {
      pad(x, CHORDS[k % CHORDS.length], next, BAR);
      // a little bell figure in each bar
      const steps = [0, 0.8, 1.6, 3.2, 4.0, 4.8];
      steps.forEach((s, i) => {
        if (Math.random() < 0.72) bell(x, x.music, BELL[(k * 2 + i * 3 + Math.floor(Math.random() * 3)) % BELL.length], next + s, 0.05, 2.2);
      });
      next += BAR;
      k++;
    }
  };
  loop();
  x.timer = window.setInterval(loop, 1000);
}

export function soundOn() {
  return on;
}

export function setSound(v: boolean) {
  const x = ensure();
  if (!x) return;
  on = v;
  try {
    localStorage.setItem("onyx-sound", v ? "1" : "0");
  } catch {}
  const t = x.ac.currentTime;
  if (v) {
    void x.ac.resume();
    if (x.timer === null) schedule(x);
    x.music.gain.cancelScheduledValues(t);
    x.music.gain.setValueAtTime(x.music.gain.value, t);
    x.music.gain.linearRampToValueAtTime(1, t + 2.5);
  } else {
    x.music.gain.cancelScheduledValues(t);
    x.music.gain.setValueAtTime(x.music.gain.value, t);
    x.music.gain.linearRampToValueAtTime(0, t + 1.2);
    window.setTimeout(() => {
      if (!on && c && c.timer !== null) {
        clearInterval(c.timer);
        c.timer = null;
      }
    }, 1400);
  }
  listeners.forEach((f) => f(v));
}

export function wantedSound() {
  try {
    return localStorage.getItem("onyx-sound") === "1";
  } catch {
    return false;
  }
}

export function onSoundChange(f: (v: boolean) => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

/** Soft bell for a click. Silent unless sound is on. */
export function chime() {
  if (!on) return;
  const x = ensure();
  if (!x) return;
  const n = BELL[Math.floor(Math.random() * 5) + 2];
  bell(x, x.fx, n, x.ac.currentTime + 0.005, 0.12, 1.2);
  bell(x, x.fx, n + 7, x.ac.currentTime + 0.07, 0.05, 1.0);
}
