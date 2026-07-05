/**
 * Canvas draw loop, keyboard rendering, particles & juice.
 * Visual layer only — timing/judging lives in game.js.
 */
import { G, now, songEnd, sweepMisses, $, setLaneHelpers, burst, REDUCED } from './game.js';
import { playTone } from './synth.js';

const cv = $('stage');
const cx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
let keys = [];
let keyByNote = {};
let KB_H = 150;
let HIT_Y = 0;

const TRK_COL = ['#FFB341', '#FFB341', '#3FD4E0', '#B48CFF', '#7CE57A', '#FF8FB6'];

/* cached per-resize gradients + backdrop props (no per-frame allocation) */
let bgGrad, hitGrad, bedGrad, whiteGrad, whiteLitGrad, edgeL, edgeR;
let stars = [];
const AURORA = [ // slow-drifting nebula blobs behind the note field
  { c: '150,110,255', x: 0.20, y: 0.28, r: 0.52, sx: 0.00011, sy: 0.00007, p: 0.0 },
  { c: '63,212,224',  x: 0.80, y: 0.22, r: 0.46, sx: 0.00009, sy: 0.00006, p: 2.1 },
  { c: '255,179,65',  x: 0.50, y: 0.62, r: 0.60, sx: 0.00006, sy: 0.00005, p: 4.2 },
];

const RGB = {};
function rgb(col) { // '#RRGGBB' -> 'r,g,b' (memoized)
  let c = RGB[col];
  if (!c) {
    const n = parseInt(col.slice(1), 16);
    c = RGB[col] = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }
  return c;
}

function isBlack(n) {
  return [1, 3, 6, 8, 10].includes(n % 12);
}

export function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  cv.width = W * DPR;
  cv.height = H * DPR;
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  KB_H = Math.min(190, Math.max(110, H * 0.2));
  HIT_Y = H - KB_H;
  layoutKeys();

  // rebuild cached gradients (absolute coords, so only valid per-size)
  bgGrad = cx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#070A16');
  bgGrad.addColorStop(0.55, '#0A0D1C');
  bgGrad.addColorStop(1, '#141A38');
  hitGrad = cx.createLinearGradient(0, HIT_Y - 30, 0, HIT_Y);
  hitGrad.addColorStop(0, 'rgba(255,217,132,0)');
  hitGrad.addColorStop(1, 'rgba(255,217,132,.32)');
  bedGrad = cx.createLinearGradient(0, HIT_Y, 0, H);
  bedGrad.addColorStop(0, '#0D1022');
  bedGrad.addColorStop(1, '#07091A');
  whiteGrad = cx.createLinearGradient(0, HIT_Y, 0, H);
  whiteGrad.addColorStop(0, '#F6F1E6');
  whiteGrad.addColorStop(1, '#E0DAC8');
  whiteLitGrad = cx.createLinearGradient(0, HIT_Y, 0, H);
  whiteLitGrad.addColorStop(0, '#FFF4D2');
  whiteLitGrad.addColorStop(1, '#F5CF8A');
  edgeL = cx.createLinearGradient(0, 0, 110, 0);
  edgeL.addColorStop(0, 'rgba(255,179,65,.8)');
  edgeL.addColorStop(1, 'rgba(255,179,65,0)');
  edgeR = cx.createLinearGradient(W - 110, 0, W, 0);
  edgeR.addColorStop(0, 'rgba(255,179,65,0)');
  edgeR.addColorStop(1, 'rgba(255,179,65,.8)');

  // starfield lives above the keyboard only
  stars.length = 0;
  const n = Math.max(60, Math.min(140, Math.round(W * H / 16000)));
  for (let i = 0; i < n; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * HIT_Y,
      r: Math.random() < 0.85 ? 1 : 1.6,
      a: 0.2 + Math.random() * 0.5,
      spd: 0.4 + Math.random() * 1.2,
      tw: 0.5 + Math.random(),
      ph: Math.random() * 6.28,
    });
  }
}

export function layoutKeys() {
  keys.length = 0;
  keyByNote = {};
  let mn = G.minN, mx = G.maxN;
  while (isBlack(mn)) mn--;
  while (isBlack(mx)) mx++;
  const whites = [];
  for (let n = mn; n <= mx; n++) {
    if (!isBlack(n)) whites.push(n);
  }
  const ww = W / whites.length;
  whites.forEach((n, i) => {
    const k = { n, x: i * ww, w: ww, black: false };
    keys.push(k);
    keyByNote[n] = k;
  });
  for (let n = mn; n <= mx; n++) {
    if (isBlack(n)) {
      const left = keyByNote[n - 1];
      if (!left) continue;
      const k = { n, x: left.x + left.w * 0.66, w: ww * 0.62, black: true };
      keys.push(k);
      keyByNote[n] = k;
    }
  }

  // Inject laneX and hitY into game module so pop/burst create at correct positions
  setLaneHelpers(laneX, () => HIT_Y);
}

export function laneX(n) {
  const k = keyByNote[n];
  return k ? k.x + k.w / 2 : W / 2;
}

function laneW(n) {
  const k = keyByNote[n];
  return k ? (k.black ? k.w : k.w * 0.86) : 20;
}

function roundRect(x, y, w, h, r, rb) {
  const r2 = rb === undefined ? r : rb;
  cx.beginPath();
  cx.moveTo(x + r, y);
  cx.arcTo(x + w, y, x + w, y + h, r);
  cx.arcTo(x + w, y + h, x, y + h, r2);
  cx.arcTo(x, y + h, x, y, r2);
  cx.arcTo(x, y, x + w, y, r);
  cx.closePath();
}

/* ============================================================ backdrop */
function drawBackdrop(pn) {
  cx.fillStyle = bgGrad;
  cx.fillRect(0, 0, W, H);
  const amb = Math.min(1, G.combo / 40); // scene heats up with combo
  const tt = REDUCED ? 0 : pn;

  // aurora / nebula blobs
  for (const a of AURORA) {
    const ax = (a.x + Math.sin(tt * a.sx + a.p) * 0.05) * W;
    const ay = (a.y + Math.cos(tt * a.sy + a.p) * 0.04) * H;
    const ar = a.r * Math.max(W, H) * (1 + amb * 0.15);
    const g = cx.createRadialGradient(ax, ay, 0, ax, ay, ar);
    g.addColorStop(0, `rgba(${a.c},${(0.05 + amb * 0.06 + G.pulse * 0.03).toFixed(3)})`);
    g.addColorStop(1, `rgba(${a.c},0)`);
    cx.fillStyle = g;
    cx.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
  }

  // starfield — drifts faster as combo climbs (subtle warp feel)
  const drift = REDUCED ? 0 : pn * (0.012 + amb * 0.05);
  cx.fillStyle = '#DDE4FF';
  for (const s of stars) {
    const sy = (s.y + drift * s.spd) % HIT_Y;
    const tw = REDUCED ? 0.55 : 0.5 + 0.5 * Math.sin(pn * 0.0022 * s.tw + s.ph);
    cx.globalAlpha = s.a * (0.35 + 0.65 * tw);
    cx.fillRect(s.x, sy, s.r, s.r);
  }
  cx.globalAlpha = 1;

  // "on fire" edge glow at high combo
  if (G.combo >= 30) {
    const f = REDUCED ? 0.5 : 0.5 + 0.5 * Math.sin(pn * 0.006);
    cx.globalAlpha = 0.10 + f * 0.10 + G.pulse * 0.08;
    cx.fillStyle = edgeL;
    cx.fillRect(0, 0, 110, HIT_Y);
    cx.fillStyle = edgeR;
    cx.fillRect(W - 110, 0, 110, HIT_Y);
    cx.globalAlpha = 1;
  }
}

/* ============================================================ lane beams (GH-style light columns) */
function drawBeams(pn) {
  cx.save();
  cx.globalCompositeOperation = 'lighter';
  for (const k of keys) {
    const lit = G.pressed[k.n] || ((G.keyGlow[k.n] || 0) > pn);
    if (!lit) continue;
    const c = rgb(G.glowCol[k.n] || '#FFD984');
    const bx = k.black ? k.x : k.x + k.w * 0.07;
    const bw = k.black ? k.w : k.w * 0.86;
    const g = cx.createLinearGradient(0, 0, 0, HIT_Y);
    g.addColorStop(0, `rgba(${c},0)`);
    g.addColorStop(0.55, `rgba(${c},0.05)`);
    g.addColorStop(1, `rgba(${c},0.26)`);
    cx.fillStyle = g;
    cx.fillRect(bx, 0, bw, HIT_Y);
  }
  cx.restore();
}

/* ============================================================ keyboard */
function drawKeys(pn) {
  cx.fillStyle = bedGrad;
  cx.fillRect(0, HIT_Y, W, KB_H);
  for (const k of keys) {
    if (k.black) continue;
    const lit = G.pressed[k.n] || ((G.keyGlow[k.n] || 0) > pn);
    cx.fillStyle = lit ? whiteLitGrad : whiteGrad;
    roundRect(k.x + 1, HIT_Y, k.w - 2, KB_H - 6, 0, 5);
    cx.fill();
    if (lit) { // colored lip where the key meets the hit line
      const col = G.glowCol[k.n] || '#FFD984';
      cx.fillStyle = col;
      cx.shadowColor = col;
      cx.shadowBlur = 12;
      cx.fillRect(k.x + 1, HIT_Y, k.w - 2, 5);
      cx.shadowBlur = 0;
    }
    if (k.n % 12 === 0) {
      cx.fillStyle = 'rgba(20,24,46,.55)';
      cx.font = '600 9px ui-sans-serif,system-ui';
      cx.textAlign = 'center';
      cx.fillText('C' + (Math.floor(k.n / 12) - 1), k.x + k.w / 2, H - 10);
    }
  }
  for (const k of keys) {
    if (!k.black) continue;
    const lit = G.pressed[k.n] || ((G.keyGlow[k.n] || 0) > pn);
    cx.fillStyle = lit ? '#6B5722' : '#161A2B';
    roundRect(k.x, HIT_Y, k.w, KB_H * 0.62, 0, 4);
    cx.fill();
    // glossy top edge
    cx.fillStyle = lit ? 'rgba(255,217,132,.75)' : 'rgba(255,255,255,.07)';
    cx.fillRect(k.x, HIT_Y, k.w, 3.5);
  }
}

/* ============================================================ hit line */
function drawHitLine() {
  cx.fillStyle = hitGrad;
  cx.fillRect(0, HIT_Y - 30, W, 30);
  const p = G.pulse;
  cx.fillStyle = '#FFD984';
  cx.shadowColor = '#FFD984';
  cx.shadowBlur = 14 + p * 22;
  cx.fillRect(0, HIT_Y - 2 - p, W, 2.5 + p * 2);
  cx.shadowBlur = 0;
  if (p > 0.03) { // white-hot core flash right after a hit
    cx.globalAlpha = p * 0.6;
    cx.fillStyle = '#FFFFFF';
    cx.fillRect(0, HIT_Y - 1.5, W, 1.5);
    cx.globalAlpha = 1;
  }
}

/* ============================================================ shockwave rings */
function drawRings(pn) {
  if (!G.rings.length) return;
  cx.save();
  cx.globalCompositeOperation = 'lighter';
  for (let i = G.rings.length - 1; i >= 0; i--) {
    const q = G.rings[i];
    const p = (pn - q.t0) / 480;
    if (p >= 1) { G.rings.splice(i, 1); continue; }
    const e = 1 - Math.pow(1 - p, 3);
    const base = q.strong ? 86 : 52;
    cx.strokeStyle = q.col;
    cx.globalAlpha = Math.pow(1 - p, 1.6) * (q.strong ? 0.9 : 0.55);
    cx.lineWidth = 1 + (1 - p) * (q.strong ? 6 : 3.5);
    cx.beginPath();
    cx.arc(q.x, q.y, 6 + e * base, 0, Math.PI * 2);
    cx.stroke();
    if (q.strong && p > 0.12) { // trailing inner ring on PERFECT
      const p2 = (p - 0.12) / 0.88;
      cx.globalAlpha = Math.pow(1 - p2, 1.6) * 0.5;
      cx.lineWidth = 1 + (1 - p2) * 3;
      cx.beginPath();
      cx.arc(q.x, q.y, 4 + (1 - Math.pow(1 - p2, 3)) * base * 0.6, 0, Math.PI * 2);
      cx.stroke();
    }
  }
  cx.restore();
  cx.globalAlpha = 1;
}

/* ============================================================ particles */
function drawParticles() {
  if (!G.parts.length) return;
  cx.save();
  cx.globalCompositeOperation = 'lighter';
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const q = G.parts[i];
    q.x += q.vx;
    q.y += q.vy;
    q.vy += q.g;
    q.vx *= 0.985;
    q.life -= q.dk;
    if (q.life <= 0) { G.parts.splice(i, 1); continue; }
    if (q.spark) { // fast streak
      cx.strokeStyle = q.col;
      cx.globalAlpha = q.life * 0.9;
      cx.lineWidth = 1.4;
      cx.beginPath();
      cx.moveTo(q.x, q.y);
      cx.lineTo(q.x - q.vx * 2.2, q.y - q.vy * 2.2);
      cx.stroke();
    } else { // glow dot: soft halo + bright core
      cx.fillStyle = q.col;
      cx.globalAlpha = q.life * 0.22;
      cx.beginPath();
      cx.arc(q.x, q.y, q.r * 2.6, 0, Math.PI * 2);
      cx.fill();
      cx.globalAlpha = q.life;
      cx.beginPath();
      cx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      cx.fill();
    }
  }
  cx.restore();
  cx.globalAlpha = 1;
}

/* ============================================================ judgment pops */
function drawPops(pn) {
  for (let i = G.pops.length - 1; i >= 0; i--) {
    const q = G.pops[i];
    const p = (pn - q.t0) / 760;
    if (p >= 1) { G.pops.splice(i, 1); continue; }
    const a = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
    // scale-pop: overshoot, settle, hold
    const s = p < 0.16 ? 0.4 + (p / 0.16) * 0.78
      : p < 0.3 ? 1.18 - ((p - 0.16) / 0.14) * 0.18
      : 1;
    const perfect = q.kind === 'perfect';
    const rise = (1 - Math.pow(1 - p, 2)) * (q.kind === 'miss' ? -14 : 40);
    cx.globalAlpha = a;
    cx.textAlign = 'center';
    if (perfect) { cx.shadowColor = q.col; cx.shadowBlur = 14; }
    cx.fillStyle = q.col;
    cx.font = `800 ${Math.round((perfect ? 19 : 15) * s)}px ui-sans-serif,system-ui`;
    cx.fillText(q.txt, q.x, q.y - rise);
    cx.shadowBlur = 0;
  }
  cx.globalAlpha = 1;
}

/* ============================================================ endcard */
function drawEndcard(t, pn) {
  if (!G.notes.length || t < songEnd()) return;
  if (!G.finished) {
    G.finished = true;
    G.running = false;
    G.pausedAt = songEnd();
    G.endAt = pn;
  }
  const p = REDUCED ? 1 : Math.min(1, (pn - G.endAt) / 800);
  const e = 1 - Math.pow(1 - p, 3);
  cx.fillStyle = `rgba(7,9,20,${(0.82 * e).toFixed(3)})`;
  cx.fillRect(0, 0, W, HIT_Y);
  cx.globalAlpha = e;
  const cy = H * 0.28 + (1 - e) * 24;
  cx.textAlign = 'center';
  cx.fillStyle = '#FFD984';
  cx.shadowColor = '#FFD984';
  cx.shadowBlur = 24 * e;
  cx.font = '800 36px ui-sans-serif,system-ui';
  cx.fillText(G.mode === 'play' ? 'SONG COMPLETE' : 'PERFORMANCE COMPLETE', W / 2, cy);
  cx.shadowBlur = 0;
  if (G.mode === 'play') {
    const acc = G.judged ? Math.round(100 * G.hits / G.judged) : 0;
    const [rank, rcol] =
      acc >= 97 ? ['S', '#FFD984'] :
      acc >= 92 ? ['A', '#3FD4E0'] :
      acc >= 83 ? ['B', '#B48CFF'] :
      acc >= 70 ? ['C', '#7CE57A'] : ['D', '#8C93B0'];
    cx.fillStyle = rcol;
    cx.shadowColor = rcol;
    cx.shadowBlur = 30 * e;
    cx.font = '800 84px ui-sans-serif,system-ui';
    cx.fillText(rank, W / 2, cy + 104);
    cx.shadowBlur = 0;
    cx.fillStyle = '#EDEAF6';
    cx.font = '700 17px ui-sans-serif,system-ui';
    cx.fillText(
      `Score ${G.score.toLocaleString()}   ·   Accuracy ${acc}%   ·   Max combo ${G.maxCombo}`,
      W / 2,
      cy + 148
    );
    if (G.judged > 0 && G.hits === G.judged) {
      cx.fillStyle = '#FFD984';
      cx.font = '800 14px ui-sans-serif,system-ui';
      cx.fillText('★ FULL COMBO ★', W / 2, cy + 176);
    }
  }
  cx.fillStyle = '#8C93B0';
  cx.font = '600 13px ui-sans-serif,system-ui';
  cx.fillText('⟲ Restart to try again — or drop in another MIDI', W / 2, cy + (G.mode === 'play' ? 208 : 52));
  cx.globalAlpha = 1;
}

/* ============================================================ main loop */
export function draw() {
  requestAnimationFrame(draw);
  const t = now();
  const pn = performance.now();
  const pxPerMs = HIT_Y / (G.leadSec * 1000);

  // decay juice envelopes
  G.pulse *= 0.93;
  if (G.pulse < 0.01) G.pulse = 0;
  G.shake *= 0.86;
  if (G.shake < 0.1) G.shake = 0;

  cx.clearRect(0, 0, W, H);
  cx.save();
  if (G.shake && !REDUCED) {
    cx.translate((Math.random() - 0.5) * 2 * G.shake, (Math.random() - 0.5) * 2 * G.shake);
  }

  // backdrop (transparent when YouTube behind)
  if (!G.yt.active) drawBackdrop(pn);

  // lane guides — octave lines slightly brighter
  cx.lineWidth = 1;
  for (const k of keys) {
    if (k.black) continue;
    cx.strokeStyle = k.n % 12 === 0 ? 'rgba(140,147,176,.14)' : 'rgba(140,147,176,.06)';
    cx.beginPath();
    cx.moveTo(k.x, 0);
    cx.lineTo(k.x, HIT_Y);
    cx.stroke();
  }

  drawBeams(pn);

  // notes
  if (G.notes.length) {
    if (G.mode === 'play' && (G.running || G.yt.active)) sweepMisses(t);
    for (const o of G.notes) {
      const yHead = HIT_Y - (o.t - t) * pxPerMs;
      const hPix = Math.max(10, o.d * pxPerMs);
      const yTop = yHead - hPix;
      if (yHead < -20) break;
      if (yTop > H) continue;

      // watch-mode autoplay sound
      if (G.mode === 'watch' && !o.sounded && o.t <= t && t - o.t < 120) {
        o.sounded = true;
        playTone(o.n, (o.v || 90) / 127, Math.min(1.2, o.d / 1000 + 0.25));
        const c = TRK_COL[o.trk % TRK_COL.length];
        G.keyGlow[o.n] = performance.now() + Math.min(600, o.d);
        G.glowCol[o.n] = c;
        burst(o.n, c, 8);
      }

      const col = TRK_COL[o.trk % TRK_COL.length];
      const w = laneW(o.n);
      const x = laneX(o.n) - w / 2;

      if (o.hit) { // caught: flash outward and dissolve
        const k = o.hitAt ? 1 - (pn - o.hitAt) / 260 : 0;
        if (k <= 0) continue;
        const grow = (1 - k) * 6;
        cx.globalAlpha = 0.5 * k;
        cx.fillStyle = col;
        cx.shadowColor = col;
        cx.shadowBlur = 18 * k;
        roundRect(x - grow / 2, yTop - grow / 2, w + grow, hPix + grow, 6);
        cx.fill();
        cx.shadowBlur = 0;
        cx.globalAlpha = 1;
        continue;
      }

      if (o.missed) { // fizzled: dim red husk
        cx.globalAlpha = 1;
        cx.fillStyle = 'rgba(255,90,110,.30)';
        roundRect(x, yTop, w, hPix, 5);
        cx.fill();
        continue;
      }

      // live note: depth fade toward the horizon, ignition near the line
      const depth = 0.55 + 0.45 * Math.min(1, Math.max(0, yHead / HIT_Y));
      const near = yHead > HIT_Y - 130 && yHead < HIT_Y + 40;

      // falling trail above the block
      const tl = Math.min(90, 40 + hPix * 0.5);
      cx.globalAlpha = 0.08 * depth;
      cx.fillStyle = col;
      cx.fillRect(x + w * 0.28, yTop - tl, w * 0.44, tl);

      // body with soft glow
      cx.globalAlpha = depth;
      cx.fillStyle = col;
      cx.shadowColor = col;
      cx.shadowBlur = near ? 24 : 13;
      roundRect(x, yTop, w, hPix, 5);
      cx.fill();
      cx.shadowBlur = 0;

      // cheap bevel: gloss on top, shade at the base
      cx.globalAlpha = depth * 0.22;
      cx.fillStyle = '#FFFFFF';
      roundRect(x + 1.5, yTop + 1.5, w - 3, Math.max(3, hPix * 0.32), 4);
      cx.fill();
      cx.globalAlpha = depth * 0.20;
      cx.fillStyle = '#000000';
      roundRect(x + 1.5, yHead - Math.max(4.5, hPix * 0.22), w - 3, Math.max(3, hPix * 0.22 - 1.5), 4);
      cx.fill();

      // bright leading edge — flares as it reaches the hit line
      cx.globalAlpha = depth * (near ? 0.95 : 0.5);
      cx.fillStyle = '#FFFFFF';
      roundRect(x + 2, yHead - 4, w - 4, 3, 2);
      cx.fill();
      cx.globalAlpha = 1;
    }
  }

  drawHitLine();
  drawKeys(pn);
  drawRings(pn);
  drawParticles();
  drawPops(pn);
  cx.restore();
  drawEndcard(t, pn);
}
