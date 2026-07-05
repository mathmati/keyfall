# Agent Brief — Phase 3: Any-song charts via separation → transcription

**Audience:** a capable coding agent (Opus-class) acting as orchestrator, spinning up
sub-agents for independent pieces. **Prereq reading:** `docs/ROADMAP.md`,
`src/transcribe.js`, `src/game.js` (chart format + `loadChart`), `src/main.js` (drop routing).

## Goal

Let a user drop **any song** (full band mix) and get a **playable piano chart** that is
markedly cleaner than running Basic Pitch on the raw mix. The mechanism is a two-stage
pipeline: **source-separate the piano stem, then transcribe that stem.**

This is explicitly *not* a Whisper task. Whisper is speech ASR. The two models here are a
**separation** model (Demucs / HT-Demucs / BS-Roformer family) and the **transcription**
model we already ship (Spotify Basic Pitch). See the model reference in `docs/ROADMAP.md`.

## Why this is the highest-value lever

`src/transcribe.js` today runs Basic Pitch on the **full mix**, so — as the README admits —
"the model detects all pitched instruments" and full-band input is noisy. Feeding Basic Pitch
a **clean piano stem** instead of the mix is the single biggest quality improvement available.
The transcription code already exists and works well on clean piano input; we're just giving
it clean input.

## The core constraint: client-first, server-optional

Keyfall's identity is "runs entirely in your browser, no server, no API keys." But
production-quality separation models (HT-Demucs, BS-Roformer) do **not** run comfortably
client-side. Resolve this with **graceful degradation**, not by breaking the promise:

- **If no separation backend is configured** → behave exactly as today (Basic Pitch on the
  full mix), with the existing honest "full mixes will be noisy" messaging. Zero regression.
- **If a separation backend IS configured** (opt-in, user-supplied or self-hosted URL) → route
  full-mix audio through it first, then transcribe the returned piano stem.

The client must never *require* the server. Detect availability; fall back silently and
transparently.

## Suggested architecture

Decompose into independent sub-agent tasks:

1. **Separation service (optional, self-hostable).** A tiny stateless HTTP service:
   `POST /separate` (audio bytes) → piano stem (wav/mp3 bytes). Wrap Demucs/HT-Demucs or a
   BS-Roformer checkpoint. Document how to run it locally (Docker) and that it's **optional**.
   Keep it out of the client bundle. Consider a request size cap and a simple job/timeout model
   — separation is slow (seconds to minutes).
2. **Client separation adapter** (`src/separate.js`, new). Reads a configured backend URL
   (e.g. `import.meta.env.VITE_SEPARATE_URL` or a Setup-dock field, persisted to
   `localStorage`). Exposes `isSeparationAvailable()` and
   `async separatePiano(file) -> Blob`. Returns `null`/throws cleanly when unavailable so the
   caller can fall back.
3. **Pipeline wiring** in `src/transcribe.js` / `src/main.js`. When a full-mix audio file is
   dropped and separation is available, show a "Separating piano…" progress stage, then hand
   the stem to the existing Basic Pitch path. Reuse the existing `transcribeDialog` progress
   UI (`transcribeFill`, `transcribeLabel`) — add a stage before "Loading AI model…".
4. **Post-processing tuning for stems.** A clean stem wants different default slider values
   than a raw mix (`onsetThreshold`, `frameThreshold`, `minNoteLength`, `minAmplitude` in
   `getPostProcessParams`/`postProcess`). Pick stem-friendly defaults; keep the sliders.
5. **Track assignment.** `postProcess` currently splits tracks by pitch
   (`n.pitchMidi < 60 ? 2 : 1`) into left/right hand. Keep or refine, but the output must
   stay in the chart format `{ n, t, d, v, trk }` so `loadChart` and the renderer are
   untouched.

## Acceptance criteria

- With no backend configured, behavior is **identical to today** — no regressions, tests pass.
- With a backend configured, dropping a full-mix song yields a **noticeably cleaner** piano
  chart than the raw-mix path (A/B on the same song; fewer spurious cross-instrument notes).
- Output is always valid chart format; `loadChart` and the renderer need no changes.
- The separation service is genuinely optional and documented as self-hosted; the client
  bundle gains no heavy ML dependency.
- `npm run build` and `npm test` pass.
- The "no server, no API keys" promise still holds for the default (unconfigured) experience —
  say so clearly in UI copy and README.

## Explicit non-goals / cautions

- **Don't** try to run HT-Demucs/BS-Roformer in the browser to preserve the no-server promise —
  quality isn't there client-side yet. Server-optional is the deliberate design.
- **Don't** reach for Whisper for the note transcription — wrong model family (it's for speech
  / lyrics). See `docs/ROADMAP.md` model reference.
- **Don't** touch the timing/scoring engine or chart schema. New inputs make charts; they don't
  change gameplay.
- Set expectations: even dedicated piano separation has audible bleed/artifacts today — the
  chart will be better than the mix, not perfect. Message accordingly.
