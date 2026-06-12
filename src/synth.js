/**
 * WebAudio synthesizer — simple triangle+sine tone for note playback.
 * Ported from keyfall-v1.html.
 */
let AC = null;
let master = null;

export function audio() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain();
    master.gain.value = 0.5;
    master.connect(AC.destination);
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}

export function getAudioContext() {
  return AC;
}

export function playTone(midi, vel = 0.8, dur = 0.6) {
  const ac = audio();
  const t = ac.currentTime;
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const o1 = ac.createOscillator();
  const o2 = ac.createOscillator();
  const g = ac.createGain();
  o1.type = 'triangle';
  o1.frequency.value = f;
  o2.type = 'sine';
  o2.frequency.value = f * 2;
  const g2 = ac.createGain();
  g2.gain.value = 0.25;
  o1.connect(g);
  o2.connect(g2);
  g2.connect(g);
  g.connect(master);
  const peak = 0.16 * vel;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.18, dur));
  o1.start(t);
  o2.start(t);
  o1.stop(t + dur + 0.1);
  o2.stop(t + dur + 0.1);
}
