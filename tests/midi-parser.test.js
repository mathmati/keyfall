/**
 * MIDI parser test — parse reference/test.mid, expect 8 notes
 * at 0/500/1000…3500 ms, all 500 ms duration.
 * Uses vitest.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { parseMidi } from '../src/midi-file.js';

describe('MIDI parser', () => {
  it('parses test.mid into 8 notes at 500ms intervals', () => {
    const filePath = resolve(__dirname, '..', 'reference', 'test.mid');
    const buf = readFileSync(filePath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const notes = parseMidi(ab);

    expect(notes).toHaveLength(8);

    for (let i = 0; i < 8; i++) {
      expect(notes[i].t).toBeCloseTo(i * 500, -1); // within 10ms
      expect(notes[i].d).toBeCloseTo(500, -1);
    }
  });

  it('throws on non-MIDI data', () => {
    const garbage = new ArrayBuffer(16);
    expect(() => parseMidi(garbage)).toThrow('Not a MIDI file');
  });
});
