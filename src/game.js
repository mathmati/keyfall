/**
 * Game state, clock, judging, scoring.
 * Ported from keyfall-v1.html.
 */
import { audio, playTone } from './synth.js';

/* ============================================================ helpers */
export const $ = (id) => document.getElementById(id);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let toastT;
export function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), ms);
}

/* ============================================================ game state */
export const G = {
  notes: [],
  minN: 48,
  maxN: 84,
  mode: 'play',       // 'play' | 'watch'
  running: false,
  finished: false,
  startPerf: 0,
  pausedAt: 0,
  leadSec: 2.4,
  octShift: 0,
  score: 0,
  combo: 0,
  maxCombo: 0,
  hits: 0,
  judged: 0,
  pops: [],
  parts: [],
  keyGlow: {},
  pressed: {},
  yt: {
    player: null,
    ready: false,
    active: false,
    offset: 0,
    lastPoll: 0,
    lastTime: 0,
    playing: false
  },
};

export function songEnd() {
  return G.notes.length
    ? G.notes[G.notes.length - 1].t + G.notes[G.notes.length - 1].d + 1500
    : 0;
}

export function now() {
  if (G.yt.active && G.yt.player && G.yt.ready) {
    const since = (performance.now() - G.yt.lastPoll) / 1000;
    const vt = G.yt.lastTime + (G.yt.playing ? since : 0);
    return (vt - G.yt.offset) * 1000;
  }
  if (!G.running) return G.pausedAt;
  return performance.now() - G.startPerf;
}

/* ============================================================ chart loading */
let onLayoutKeys = null;
export function setLayoutKeysCallback(fn) { onLayoutKeys = fn; }

export function loadChart(notes, name) {
  G.notes = notes.map(o => ({ ...o, hit: false, missed: false, sounded: false }));
  let mn = 127, mx = 0;
  for (const o of notes) { mn = Math.min(mn, o.n); mx = Math.max(mx, o.n); }
  G.minN = clamp(mn - 2, 21, 108);
  G.maxN = clamp(mx + 2, 21, 108);
  if (G.maxN - G.minN < 24) {
    const c = (G.maxN + G.minN) >> 1;
    G.minN = clamp(c - 12, 21, 108);
    G.maxN = clamp(c + 12, 21, 108);
  }
  resetRun();
  $('start').classList.add('gone');
  toast(`Loaded ${name} — ${notes.length} notes. ${G.yt.active ? 'Press play on the video.' : 'Starting…'}`);
  if (!G.yt.active) startRun();
  if (onLayoutKeys) onLayoutKeys();
}

export function resetRun() {
  G.score = 0;
  G.combo = 0;
  G.maxCombo = 0;
  G.hits = 0;
  G.judged = 0;
  G.pops.length = 0;
  G.parts.length = 0;
  G.finished = false;
  for (const o of G.notes) { o.hit = o.missed = o.sounded = false; }
  G.pausedAt = 0;
  G.running = false;
  updateHud();
}

export function startRun() {
  audio();
  G.startPerf = performance.now() - G.pausedAt;
  G.running = true;
}

/* ============================================================ demo chart (Für Elise — public domain) */
export function demoChart() {
  const SX = 130; // ms per 16th
  const mel = [
    [76, 1], [75, 1], [76, 1], [75, 1], [76, 1], [71, 1], [74, 1], [72, 1],
    [69, 2], [0, 1], [60, 1], [64, 1], [69, 1], [71, 2], [0, 1], [64, 1], [68, 1], [71, 1],
    [72, 2], [0, 1], [64, 1], [76, 1], [75, 1], [76, 1], [75, 1], [76, 1], [71, 1], [74, 1], [72, 1],
    [69, 2], [0, 1], [60, 1], [64, 1], [69, 1], [71, 2], [0, 1], [64, 1], [72, 1], [71, 1], [69, 6]
  ];
  const bass = [
    [8, 45], [9, 52], [10, 57], [14, 40], [15, 52], [16, 56], [20, 45], [21, 52], [22, 57],
    [32, 45], [33, 52], [34, 57], [38, 40], [39, 52], [40, 56], [44, 45], [45, 52], [46, 57]
  ];
  const notes = [];
  let cur = 0;
  for (const [n, len] of mel) {
    if (n) notes.push({ n, t: cur * SX, d: len * SX * 0.92, trk: 1, v: 96 });
    cur += len;
  }
  for (const [pos, n] of bass) {
    notes.push({ n, t: pos * SX, d: SX * 0.92, trk: 2, v: 80 });
  }
  notes.sort((a, b) => a.t - b.t);
  return notes;
}

/* ============================================================ judging */
const PERFECT = 140;
const GOOD = 320;

export function judgeHit(midi) {
  const t = now();
  let best = null, bestAbs = 1e9;
  for (const o of G.notes) {
    if (o.n !== midi || o.hit || o.missed) continue;
    const dt = o.t - t;
    if (dt > GOOD) break;
    const a = Math.abs(dt);
    if (a <= GOOD && a < bestAbs) { best = o; bestAbs = a; }
  }
  if (best) {
    best.hit = true;
    G.judged++;
    G.hits++;
    const perfect = bestAbs <= PERFECT;
    G.combo++;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    const mult = Math.min(4, 1 + Math.floor(G.combo / 10));
    G.score += (perfect ? 100 : 50) * mult;
    pop(best.n, perfect ? 'PERFECT' : 'GOOD', perfect ? '#FFD984' : '#3FD4E0');
    burst(best.n, perfect ? '#FFD984' : '#3FD4E0', perfect ? 18 : 10);
    G.keyGlow[best.n] = performance.now() + 260;
  }
  updateHud();
}

export function sweepMisses(t) {
  for (const o of G.notes) {
    if (o.hit || o.missed) continue;
    if (t - o.t > GOOD) { o.missed = true; G.judged++; G.combo = 0; pop(o.n, 'MISS', '#FF5A6E'); }
    else if (o.t > t) break;
  }
}

export function updateHud() {
  $('hScore').textContent = G.score.toLocaleString();
  $('hCombo').textContent = G.combo;
  $('hAcc').textContent = G.judged ? Math.round(100 * G.hits / G.judged) + '%' : '—';
}

/* ============================================================ visual effects (referenced by renderer) */
// These need laneX and hitY from renderer, so we accept injected helpers
let _laneX = () => 0;
let _hitY = () => 0;
export function setLaneHelpers(laneXFn, hitYFn) { _laneX = laneXFn; _hitY = hitYFn; }

export function pop(n, txt, col) {
  G.pops.push({ x: _laneX(n), y: _hitY() - 60, txt, col, t0: performance.now() });
}

export function burst(n, col, cnt) {
  const x = _laneX(n);
  const y = _hitY();
  for (let i = 0; i < cnt; i++) {
    const a = Math.PI * (1.1 + Math.random() * 0.8);
    const s = 2 + Math.random() * 4.5;
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2.2, life: 1, col });
  }
}

/* ============================================================ input handler (called from midi-input) */
export function noteOn(midi, vel) {
  G.pressed[midi] = true;
  G.keyGlow[midi] = performance.now() + 200;
  if (G.mode === 'play') {
    playTone(midi, vel, 0.5);
    if (G.notes.length) judgeHit(midi);
  }
}

export function noteOff(midi) {
  delete G.pressed[midi];
}
