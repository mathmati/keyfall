/**
 * MIDI file parser (SMF format 0/1, PPQ timing).
 * Ported verbatim from keyfall-v1.html — tested and working.
 */
export function parseMidi(buf) {
  const d = new DataView(buf);
  let p = 0;
  const u32 = () => { const v = d.getUint32(p); p += 4; return v; };
  const u16 = () => { const v = d.getUint16(p); p += 2; return v; };
  const u8  = () => d.getUint8(p++);
  const vlq = () => { let v = 0, b; do { b = u8(); v = (v << 7) | (b & 0x7F); } while (b & 0x80); return v; };

  if (u32() !== 0x4D546864) throw new Error('Not a MIDI file');
  const hlen = u32(), fmt = u16(), ntrk = u16(), div = u16();
  p += hlen - 6;
  if (div & 0x8000) throw new Error('SMPTE-timed MIDI not supported');

  const tempos = [{ tick: 0, us: 500000 }];
  const raw = [];

  for (let t = 0; t < ntrk && p < d.byteLength - 8; t++) {
    const id = u32(), len = u32();
    const end = p + len;
    if (id !== 0x4D54726B) { p = end; t--; continue; }
    let tick = 0, run = 0;
    while (p < end) {
      tick += vlq();
      let st = u8();
      if (st < 0x80) { p--; st = run; } else if (st < 0xF0) run = st;
      if (st === 0xFF) {
        const type = u8();
        const l = vlq();
        const next = p + l;
        if (type === 0x51 && l === 3) {
          tempos.push({ tick, us: (u8() << 16) | (u8() << 8) | u8() });
        }
        p = next;
      } else if (st === 0xF0 || st === 0xF7) {
        p += vlq();
      } else {
        const hi = st & 0xF0;
        if (hi === 0x90) {
          const n = u8(), v = u8();
          raw.push({ tick, on: v > 0, n, v, trk: t });
        } else if (hi === 0x80) {
          const n = u8(), v = u8();
          raw.push({ tick, on: false, n, v, trk: t });
        } else if (hi === 0xC0 || hi === 0xD0) {
          u8();
        } else {
          u8(); u8();
        }
      }
    }
    p = end;
  }

  tempos.sort((a, b) => a.tick - b.tick);

  // tick -> ms via tempo map
  const seg = [];
  let ms = 0;
  for (let i = 0; i < tempos.length; i++) {
    if (i > 0) ms += (tempos[i].tick - tempos[i - 1].tick) * tempos[i - 1].us / (div * 1000);
    seg.push({ tick: tempos[i].tick, ms, us: tempos[i].us });
  }
  const tick2ms = (tk) => {
    let s = seg[0];
    for (let i = seg.length - 1; i >= 0; i--) {
      if (seg[i].tick <= tk) { s = seg[i]; break; }
    }
    return s.ms + (tk - s.tick) * s.us / (div * 1000);
  };

  raw.sort((a, b) => a.tick - b.tick || (a.on ? 1 : -1));

  const open = {};
  const notes = [];
  for (const e of raw) {
    const key = e.trk + ':' + e.n;
    if (e.on) {
      (open[key] = open[key] || []).push(e);
    } else {
      const st = (open[key] || []).shift();
      if (st) {
        const t0 = tick2ms(st.tick), t1 = tick2ms(e.tick);
        if (t1 > t0) notes.push({ n: e.n, t: t0, d: t1 - t0, trk: st.trk, v: st.v });
      }
    }
  }

  notes.sort((a, b) => a.t - b.t);
  if (!notes.length) throw new Error('No notes found in this MIDI file');
  return notes;
}
