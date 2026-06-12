/**
 * Boot, UI wiring, drag/drop routing.
 * Entry point for Keyfall.
 */
import './styles.css';
import { G, $, loadChart, resetRun, startRun, demoChart, toast, setLayoutKeysCallback } from './game.js';
import { resize, draw, layoutKeys } from './renderer.js';
import { parseMidi } from './midi-file.js';
import { initKeyboard, initWebMidi } from './midi-input.js';
import { loadYt, clearYt } from './youtube.js';
import { isAudioFile, handleAudioFile, initTranscribeUI } from './transcribe.js';

/* ============================================================ init */
setLayoutKeysCallback(layoutKeys);
initKeyboard();
initWebMidi();
initTranscribeUI();

/* ============================================================ file handling */
function handleFile(f) {
  if (isAudioFile(f.name)) {
    handleAudioFile(f);
    return;
  }
  if (!/\.midi?$/i.test(f.name)) {
    toast('Drop a .mid, .midi, or audio file (.mp3, .wav, .m4a, .ogg)');
    return;
  }
  f.arrayBuffer().then((b) => {
    try {
      loadChart(parseMidi(b), f.name);
    } catch (e) {
      toast("Couldn't read that MIDI: " + e.message);
    }
  });
}

/* ============================================================ drag & drop */
['dragenter', 'dragover'].forEach((ev) =>
  window.addEventListener(ev, (e) => {
    e.preventDefault();
    document.body.classList.add('dragging');
  })
);
['dragleave', 'drop'].forEach((ev) =>
  window.addEventListener(ev, (e) => {
    e.preventDefault();
    if (ev === 'drop' || e.target === document.body) {
      document.body.classList.remove('dragging');
    }
  })
);
window.addEventListener('drop', (e) => {
  document.body.classList.remove('dragging');
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});
$('fileInput').addEventListener('change', (e) => {
  if (e.target.files.length) handleFile(e.target.files[0]);
});

/* ============================================================ UI wiring */
$('btnLoadMidi').onclick = $('btnStartLoad').onclick = () => $('fileInput').click();
$('btnDemo').onclick = $('btnStartDemo').onclick = () => loadChart(demoChart(), 'Für Elise (demo)');
$('btnFindMidi').onclick = () => window.open('https://bitmidi.com/', '_blank');
$('btnRestart').onclick = () => {
  resetRun();
  if (G.yt.active && G.yt.player && G.yt.ready) {
    G.yt.player.seekTo(Math.max(0, G.yt.offset - G.leadSec));
  } else {
    startRun();
  }
};
$('btnDock').onclick = () => $('dock').classList.toggle('hidden');
$('btnModePlay').onclick = () => setMode('play');
$('btnModeWatch').onclick = () => setMode('watch');

function setMode(m) {
  G.mode = m;
  $('btnModePlay').classList.toggle('on', m === 'play');
  $('btnModeWatch').classList.toggle('on', m === 'watch');
  resetRun();
  if (G.notes.length && !G.yt.active) startRun();
}

$('lead').oninput = (e) => {
  G.leadSec = +e.target.value;
  $('leadVal').textContent = G.leadSec.toFixed(1);
};
$('oct').oninput = (e) => {
  G.octShift = +e.target.value;
  $('octVal').textContent = G.octShift;
};
$('offset').oninput = (e) => {
  G.yt.offset = +e.target.value;
  $('offVal').textContent = G.yt.offset.toFixed(2);
};
$('btnYtLoad').onclick = () => loadYt($('ytUrl').value.trim());
$('btnYtClear').onclick = () => clearYt();

/* ============================================================ start render loop */
window.addEventListener('resize', resize);
resize();
draw();
