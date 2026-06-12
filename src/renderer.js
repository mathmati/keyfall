/**
 * Canvas draw loop, keyboard rendering, particles.
 * Ported from keyfall-v1.html.
 */
import { G, now, songEnd, sweepMisses, $, setLaneHelpers, burst } from './game.js';
import { playTone } from './synth.js';

const cv = $('stage');
const cx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
let keys = [];
let keyByNote = {};
let KB_H = 150;
let HIT_Y = 0;

const TRK_COL = ['#FFB341', '#FFB341', '#3FD4E0', '#B48CFF', '#7CE57A', '#FF8FB6'];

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

function drawKeys() {
  const pn = performance.now();
  cx.fillStyle = '#0D1022';
  cx.fillRect(0, HIT_Y, W, KB_H);
  for (const k of keys) {
    if (!k.black) {
      const lit = G.pressed[k.n] || ((G.keyGlow[k.n] || 0) > pn);
      cx.fillStyle = lit ? '#FFE9B8' : '#F2EDE3';
      roundRect(k.x + 1, HIT_Y, k.w - 2, KB_H - 6, 0, 5);
      cx.fill();
      if (lit) {
        const bg = cx.createLinearGradient(0, HIT_Y - 90, 0, HIT_Y);
        bg.addColorStop(0, 'rgba(255,217,132,0)');
        bg.addColorStop(1, 'rgba(255,217,132,.5)');
        cx.fillStyle = bg;
        cx.fillRect(k.x + 1, HIT_Y - 90, k.w - 2, 90);
      }
      if (k.n % 12 === 0) {
        cx.fillStyle = 'rgba(20,24,46,.55)';
        cx.font = '600 9px ui-sans-serif,system-ui';
        cx.textAlign = 'center';
        cx.fillText('C' + (Math.floor(k.n / 12) - 1), k.x + k.w / 2, H - 10);
      }
    }
  }
  for (const k of keys) {
    if (k.black) {
      const lit = G.pressed[k.n] || ((G.keyGlow[k.n] || 0) > pn);
      cx.fillStyle = lit ? '#5A4A1E' : '#161A2B';
      roundRect(k.x, HIT_Y, k.w, KB_H * 0.62, 0, 4);
      cx.fill();
      if (lit) {
        cx.fillStyle = 'rgba(255,217,132,.4)';
        roundRect(k.x, HIT_Y, k.w, 4, 0, 0);
        cx.fill();
      }
    }
  }
}

function drawParticles() {
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const q = G.parts[i];
    q.x += q.vx;
    q.y += q.vy;
    q.vy += 0.22;
    q.life -= 0.025;
    if (q.life <= 0) { G.parts.splice(i, 1); continue; }
    cx.globalAlpha = q.life;
    cx.fillStyle = q.col;
    cx.fillRect(q.x - 1.5, q.y - 1.5, 3, 3);
  }
  cx.globalAlpha = 1;
}

function drawPops() {
  const pn = performance.now();
  for (let i = G.pops.length - 1; i >= 0; i--) {
    const q = G.pops[i];
    const a = 1 - (pn - q.t0) / 700;
    if (a <= 0) { G.pops.splice(i, 1); continue; }
    cx.globalAlpha = a;
    cx.fillStyle = q.col;
    cx.font = '800 15px ui-sans-serif,system-ui';
    cx.textAlign = 'center';
    cx.fillText(q.txt, q.x, q.y - (1 - a) * 34);
  }
  cx.globalAlpha = 1;
}

function drawEndcard(t) {
  if (!G.notes.length || G.finished || t < songEnd()) {
    if (!G.notes.length || t < songEnd()) return;
  }
  if (!G.finished) {
    G.finished = true;
    G.running = false;
    G.pausedAt = songEnd();
  }
  cx.fillStyle = 'rgba(10,13,28,.78)';
  cx.fillRect(0, 0, W, HIT_Y);
  cx.fillStyle = '#FFD984';
  cx.textAlign = 'center';
  cx.font = '800 34px ui-sans-serif,system-ui';
  cx.fillText(G.mode === 'play' ? 'SONG COMPLETE' : 'END', W / 2, H * 0.32);
  if (G.mode === 'play') {
    cx.fillStyle = '#EDEAF6';
    cx.font = '700 18px ui-sans-serif,system-ui';
    const acc = G.judged ? Math.round(100 * G.hits / G.judged) : 0;
    cx.fillText(
      `Score ${G.score.toLocaleString()}   ·   Accuracy ${acc}%   ·   Max combo ${G.maxCombo}`,
      W / 2,
      H * 0.32 + 38
    );
  }
  cx.fillStyle = '#8C93B0';
  cx.font = '600 13px ui-sans-serif,system-ui';
  cx.fillText('⟲ Restart to try again — or drop in another MIDI', W / 2, H * 0.32 + 72);
}

export function draw() {
  requestAnimationFrame(draw);
  const t = now();
  const pxPerMs = HIT_Y / (G.leadSec * 1000);
  cx.clearRect(0, 0, W, H);

  // backdrop (transparent when YouTube behind)
  if (!G.yt.active) {
    const g = cx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0A0D1C');
    g.addColorStop(1, '#10142B');
    cx.fillStyle = g;
    cx.fillRect(0, 0, W, H);
  }

  // lane guides
  cx.strokeStyle = 'rgba(140,147,176,.07)';
  cx.lineWidth = 1;
  for (const k of keys) {
    if (!k.black) {
      cx.beginPath();
      cx.moveTo(k.x, 0);
      cx.lineTo(k.x, HIT_Y);
      cx.stroke();
    }
  }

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
        G.keyGlow[o.n] = performance.now() + Math.min(600, o.d);
        burst(o.n, TRK_COL[o.trk % TRK_COL.length], 6);
      }

      const col = o.missed ? 'rgba(255,90,110,.35)' : TRK_COL[o.trk % TRK_COL.length];
      const w = laneW(o.n);
      const x = laneX(o.n) - w / 2;
      cx.globalAlpha = o.hit ? 0.15 : 1;
      cx.fillStyle = col;
      cx.shadowColor = col;
      cx.shadowBlur = o.hit ? 0 : 12;
      roundRect(x, yTop, w, hPix, 5);
      cx.fill();
      cx.shadowBlur = 0;
      if (!o.hit && !o.missed) {
        cx.fillStyle = 'rgba(255,255,255,.35)';
        roundRect(x + 2, yHead - 4, w - 4, 3, 2);
        cx.fill();
      }
      cx.globalAlpha = 1;
    }
  }

  // hit line
  const lg = cx.createLinearGradient(0, HIT_Y - 26, 0, HIT_Y);
  lg.addColorStop(0, 'rgba(255,217,132,0)');
  lg.addColorStop(1, 'rgba(255,217,132,.30)');
  cx.fillStyle = lg;
  cx.fillRect(0, HIT_Y - 26, W, 26);
  cx.fillStyle = '#FFD984';
  cx.shadowColor = '#FFD984';
  cx.shadowBlur = 14;
  cx.fillRect(0, HIT_Y - 2, W, 2.5);
  cx.shadowBlur = 0;

  drawKeys();
  drawParticles();
  drawPops();
  drawEndcard(t);
}

