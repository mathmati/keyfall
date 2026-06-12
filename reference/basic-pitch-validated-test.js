const { BasicPitch, outputToNotesPoly, noteFramesToTime, addPitchBendsToNoteEvents } = require('@spotify/basic-pitch');
const tf = require('@tensorflow/tfjs');

(async () => {
  await tf.setBackend('cpu'); await tf.ready();
  // Synthesize 22050Hz mono: C4 (261.63), E4 (329.63), G4 (392.00), 0.6s each + chord
  const sr = 22050, dur = 0.6;
  const seq = [[261.63], [329.63], [392.0], [261.63, 329.63, 392.0]];
  const total = Math.floor(sr * dur * seq.length);
  const audio = new Float32Array(total);
  seq.forEach((freqs, i) => {
    const off = Math.floor(i * sr * dur), n = Math.floor(sr * dur);
    for (let s = 0; s < n; s++) {
      const t = s / sr;
      const env = Math.min(1, s / 200) * Math.exp(-2.2 * t); // pluck-ish envelope
      let v = 0;
      for (const f of freqs) v += Math.sin(2*Math.PI*f*t) + 0.4*Math.sin(2*Math.PI*2*f*t) + 0.15*Math.sin(2*Math.PI*3*f*t);
      audio[off + s] = 0.25 * env * v / freqs.length;
    }
  });
  const bp = new BasicPitch('http://localhost:8077/model.json');
  const frames = [], onsets = [], contours = [];
  let pct = 0;
  await bp.evaluateModel(audio,
    (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); },
    p => { pct = p; });
  const notes = noteFramesToTime(
    addPitchBendsToNoteEvents(contours,
      outputToNotesPoly(frames, onsets, 0.5, 0.3, 5)));
  console.log('Inference complete. Notes detected:', notes.length);
  for (const n of notes)
    console.log(`  midi ${n.pitchMidi}  start ${n.startTimeSeconds.toFixed(2)}s  dur ${n.durationSeconds.toFixed(2)}s  amp ${n.amplitude.toFixed(2)}`);
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
