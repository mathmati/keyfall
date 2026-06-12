/**
 * Web MIDI + computer keyboard input.
 * Ported from keyfall-v1.html.
 */
import { G, $, clamp, noteOn, noteOff, toast } from './game.js';

/* ============================================================ computer keyboard */
const KEYMAP = {
  'a': 60, 'w': 61, 's': 62, 'e': 63, 'd': 64, 'f': 65, 't': 66, 'g': 67,
  'y': 68, 'h': 69, 'u': 70, 'j': 71, 'k': 72, 'o': 73, 'l': 74,
  'p': 75, ';': 76, "'": 77
};

export function syncOffsetUi() {
  $('offset').value = G.yt.offset;
  $('offVal').textContent = G.yt.offset.toFixed(2);
  toast(`Offset ${G.yt.offset.toFixed(2)} s`, 900);
}

export function initKeyboard() {
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 'z') {
      G.octShift = clamp(G.octShift - 1, -3, 3);
      $('oct').value = G.octShift;
      $('octVal').textContent = G.octShift;
      return;
    }
    if (k === 'x') {
      G.octShift = clamp(G.octShift + 1, -3, 3);
      $('oct').value = G.octShift;
      $('octVal').textContent = G.octShift;
      return;
    }
    if (k === '[') {
      G.yt.offset = Math.round((G.yt.offset - 0.05) * 100) / 100;
      syncOffsetUi();
      return;
    }
    if (k === ']') {
      G.yt.offset = Math.round((G.yt.offset + 0.05) * 100) / 100;
      syncOffsetUi();
      return;
    }
    if (KEYMAP[k] !== undefined) {
      noteOn(KEYMAP[k] + 12 * G.octShift, 0.85);
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (KEYMAP[k] !== undefined) noteOff(KEYMAP[k] + 12 * G.octShift);
  });
}

/* ============================================================ Web MIDI */
export async function initWebMidi() {
  const el = $('midiState');
  if (!navigator.requestMIDIAccess) {
    el.textContent = 'MIDI: not supported here — computer keys work (A S D F…)';
    return;
  }
  try {
    const acc = await navigator.requestMIDIAccess();
    const hook = () => {
      let n = 0;
      acc.inputs.forEach((inp) => {
        n++;
        inp.onmidimessage = (m) => {
          const [st, d1, d2] = m.data;
          const hi = st & 0xF0;
          if (hi === 0x90 && d2 > 0) noteOn(d1, d2 / 127);
          else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) noteOff(d1);
        };
      });
      el.textContent = n
        ? `MIDI: ✓ ${n} keyboard${n > 1 ? 's' : ''} connected`
        : 'MIDI: no device — plug in a keyboard or use computer keys';
    };
    hook();
    acc.onstatechange = hook;
  } catch (e) {
    el.textContent = 'MIDI: permission blocked — computer keys still work';
  }
}
