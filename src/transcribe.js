/**
 * Basic Pitch audio-to-chart transcription.
 * NEW feature — decodes audio, runs ML inference, converts to game chart.
 */
import { $, toast, loadChart } from './game.js';

// Lazy-loaded — only import when needed (large dependencies)
let BasicPitch, outputToNotesPoly, noteFramesToTime, addPitchBendsToNoteEvents, tf;

// Cached inference results (sliders re-run cheap post-processing only)
let cachedFrames = null;
let cachedOnsets = null;
let cachedContours = null;
let cachedFilename = '';

/**
 * Check if a filename is an audio file we can transcribe.
 */
export function isAudioFile(name) {
  return /\.(mp3|wav|m4a|ogg)$/i.test(name);
}

/**
 * Handle an audio file drop/load — starts the transcription pipeline.
 */
export async function handleAudioFile(file) {
  // Show the dialog
  const dialog = $('transcribeDialog');
  const progress = $('transcribeProgress');
  const controls = $('transcribeControls');
  const fill = $('transcribeFill');
  const label = $('transcribeLabel');
  const title = $('transcribeTitle');

  dialog.classList.remove('hidden');
  controls.classList.add('hidden');
  progress.style.display = '';
  title.textContent = `Transcribing: ${file.name}`;
  fill.style.width = '0%';
  label.textContent = 'Loading AI model…';

  try {
    // Lazy-load dependencies
    if (!tf) {
      label.textContent = 'Loading TensorFlow.js…';
      tf = await import('@tensorflow/tfjs');
      try {
        await tf.setBackend('webgl');
        await tf.ready();
      } catch (e) {
        // Fallback to CPU
        await tf.setBackend('cpu');
        await tf.ready();
      }
    }

    if (!BasicPitch) {
      label.textContent = 'Loading Basic Pitch model…';
      const bp = await import('@spotify/basic-pitch');
      BasicPitch = bp.BasicPitch;
      outputToNotesPoly = bp.outputToNotesPoly;
      noteFramesToTime = bp.noteFramesToTime;
      addPitchBendsToNoteEvents = bp.addPitchBendsToNoteEvents;
    }

    // Decode audio
    label.textContent = 'Decoding audio…';
    fill.style.width = '5%';
    const arrayBuf = await file.arrayBuffer();
    const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await tempCtx.decodeAudioData(arrayBuf);
    tempCtx.close();

    // Resample to 22050 Hz mono
    label.textContent = 'Resampling to 22050 Hz mono…';
    fill.style.width = '10%';
    const targetSR = 22050;
    const numSamples = Math.ceil(decoded.duration * targetSR);
    const offCtx = new OfflineAudioContext(1, numSamples, targetSR);
    const src = offCtx.createBufferSource();
    src.buffer = decoded;
    src.connect(offCtx.destination);
    src.start(0);
    const rendered = await offCtx.startRendering();
    const audioData = rendered.getChannelData(0);

    // Run inference
    label.textContent = 'Running note detection…';
    fill.style.width = '15%';
    const modelUrl = (import.meta.env.BASE_URL || './') + 'model/model.json';
    const bp = new BasicPitch(modelUrl);
    const frames = [];
    const onsets = [];
    const contours = [];

    await bp.evaluateModel(
      audioData,
      (f, o, c) => {
        frames.push(...f);
        onsets.push(...o);
        contours.push(...c);
      },
      (p) => {
        const pct = 15 + Math.round(p * 75);
        fill.style.width = pct + '%';
        label.textContent = `Detecting notes… ${Math.round(p * 100)}%`;
      }
    );

    // Cache results
    cachedFrames = frames;
    cachedOnsets = onsets;
    cachedContours = contours;
    cachedFilename = file.name;

    fill.style.width = '100%';
    label.textContent = 'Inference complete!';

    // Show controls
    showTranscribeControls();

  } catch (err) {
    dialog.classList.add('hidden');
    toast('Transcription failed: ' + (err.message || err), 4000);
    console.error('Transcription error:', err);
  }
}

function showTranscribeControls() {
  const progress = $('transcribeProgress');
  const controls = $('transcribeControls');
  progress.style.display = 'none';
  controls.classList.remove('hidden');

  // Run initial post-processing
  updatePostProcess();
}

function getPostProcessParams() {
  return {
    onsetThreshold: parseFloat($('sensSl').value),
    frameThreshold: 0.3,
    minNoteLength: parseInt($('minLenSl').value),
    minAmplitude: parseFloat($('ampSl').value)
  };
}

function postProcess(params) {
  if (!cachedFrames) return [];
  const { onsetThreshold, frameThreshold, minNoteLength, minAmplitude } = params;

  const rawNotes = noteFramesToTime(
    addPitchBendsToNoteEvents(
      cachedContours,
      outputToNotesPoly(cachedFrames, cachedOnsets, onsetThreshold, frameThreshold, minNoteLength)
    )
  );

  // Filter by amplitude and map to game chart format
  const chart = [];
  for (const n of rawNotes) {
    if (n.amplitude < minAmplitude) continue;
    chart.push({
      n: n.pitchMidi,
      t: n.startTimeSeconds * 1000,
      d: n.durationSeconds * 1000,
      v: Math.round(n.amplitude * 127),
      trk: n.pitchMidi < 60 ? 2 : 1
    });
  }
  chart.sort((a, b) => a.t - b.t);
  return chart;
}

function updatePostProcess() {
  const params = getPostProcessParams();
  const chart = postProcess(params);
  $('noteCount').textContent = `${chart.length} notes detected`;
  // Store for the play button
  $('transcribeDialog')._currentChart = chart;
}

/**
 * Wire up the transcribe dialog event listeners.
 * Called once from main.js during init.
 */
export function initTranscribeUI() {
  // Slider labels
  $('sensSl').addEventListener('input', (e) => {
    $('sensVal').textContent = parseFloat(e.target.value).toFixed(2);
    updatePostProcess();
  });
  $('ampSl').addEventListener('input', (e) => {
    $('ampVal').textContent = parseFloat(e.target.value).toFixed(2);
    updatePostProcess();
  });
  $('minLenSl').addEventListener('input', (e) => {
    $('minLenVal').textContent = e.target.value;
    updatePostProcess();
  });

  // Play button
  $('btnTranscribePlay').addEventListener('click', () => {
    const chart = $('transcribeDialog')._currentChart;
    if (!chart || !chart.length) {
      toast('No notes to play — try lowering the sensitivity or note filter.');
      return;
    }
    $('transcribeDialog').classList.add('hidden');
    const name = cachedFilename.replace(/\.[^.]+$/, '') + ' (transcribed)';
    loadChart(chart, name);
  });

  // Cancel button
  $('btnTranscribeCancel').addEventListener('click', () => {
    $('transcribeDialog').classList.add('hidden');
  });
}
