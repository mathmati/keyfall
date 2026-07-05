# Keyfall Roadmap

Keyfall is a **browser piano rhythm game**: notes fall Guitar-Hero-style and you catch
them on a MIDI keyboard or computer keys. Everything runs client-side — no server, no
API keys. The engine (`src/game.js`, `src/renderer.js`, `src/synth.js`,
`src/midi-input.js`) is input-agnostic: it eats a **chart** and plays it.

```
chart note = { n: midiPitch, t: startMs, d: durationMs, v: velocity0-127, trk: trackIndex }
```

The strategic point that organizes everything below: **the three ways to get a chart in
are not three versions of one feature — they are three fidelity tiers.** We prioritize by
fidelity, not by input type.

| # | Path | How a chart is produced | Fidelity | Status |
|---|------|-------------------------|----------|--------|
| 1 | **MIDI drop** | `src/midi-file.js` parses `.mid` → chart | **Lossless — ground truth** | ✅ Done. Now getting a Guitar-Hero-calibre visual pass. |
| 2 | **Audio drop (solo piano)** | `src/transcribe.js` runs Spotify Basic Pitch in-browser on the file | Good on solo/simple piano, noisy on full mixes | ✅ Works; scope + honesty pass pending |
| 3 | **Audio drop (any song)** | Source-separate → piano stem → transcribe | The real "any song" magic | 🔜 Build next — see `docs/agents/03-audio-any-song-separation.md` |
| 4 | **YouTube play-along** | Video as audio backdrop; MIDI supplies the notes | Convenience, not transcription | 🔜 Mature — see `docs/agents/04-youtube-playalong.md` |

## Phase 1 — MIDI path is the product (in progress)

The MIDI path is already Guitar-Hero quality *musically* because it's lossless. Phase 1 makes
it Guitar-Hero quality *visually*: highway depth, hit-line juice, combo/multiplier spectacle,
particle and glow upgrades, a reactive backdrop, a satisfying results card — all on Canvas 2D,
no new deps, 60fps, `prefers-reduced-motion` respected. This is the flagship demo.

## Phase 2 — Audio drop, honestly scoped to solo piano

Basic Pitch already runs client-side and does well on **solo piano and simple melodies**.
No pipeline change needed — the work is product honesty: lead the audio-import UI with
"drop a solo-piano recording," set expectations, and tune the default post-processing
sliders (`onsetThreshold`, `minNoteLength`, `minAmplitude` in `src/transcribe.js`) so the
first result on a typical piano recording is playable without fiddling.

## Phase 3 — Any-song charts via separation → transcription

The magic users imagine ("drop any song, get a piano chart") is **two models in a pipeline,
neither of which is Whisper**:

1. **Source separation** — isolate the piano stem from the full mix (Demucs / HT-Demucs /
   BS-Roformer family). *Not* Whisper — Whisper is speech ASR.
2. **Transcription** — run Basic Pitch (already integrated) on the **clean stem** instead of
   the mix. This single change is the biggest quality lever we have.

The tension: separation-quality models don't run comfortably client-side, which strains our
"no server" promise. Phase 3 is therefore designed **server-optional** with graceful
degradation. Full brief: `docs/agents/03-audio-any-song-separation.md`.

## Phase 4 — YouTube play-along, matured

Today YouTube is a workaround that makes the *user* do the hard part (find a MIDI, hand-align
an offset). It's a play-along **backdrop**, not a transcription path — and should be framed and
built as exactly that: better auto-alignment, saved offsets, clearer UX. Full brief:
`docs/agents/04-youtube-playalong.md`.

## How these get built — sub-agent orchestration

Each phase brief in `docs/agents/` is written to be handed to a capable coding agent (e.g.
Opus) as a self-contained task, with constraints and acceptance criteria. The intended flow:
an **orchestrator** agent reads the brief, spins up **specialist sub-agents** for independent
pieces (e.g. the separation service vs. the client integration vs. the UI), verifies the
build, and integrates. Phase 1's visual work was itself done this way — a **Fable** sub-agent
drove the Canvas/visual overhaul while the orchestrator wrote these docs and handled review +
commit.

## Non-negotiables for every phase

- **Vanilla JS + Vite + Canvas 2D.** No framework.
- **The engine and chart format are load-bearing** — new inputs produce charts; they don't
  touch judging, timing windows, or `now()`.
- **Client-first.** Any server dependency must be optional, with the client degrading to its
  existing client-side behavior when the server is absent.
- `npm run build` and `npm test` must pass on every change.

## Model reference (for phases 2–3)

- **Separation:** [Demucs / HT-Demucs](https://github.com/facebookresearch/demucs);
  [BS-Roformer took over the 2025–26 SDX leaderboards](https://mixinggpt.com/blog/best-ai-stem-separation-tools-2026).
  Dedicated piano separation still has audible bleed today — expect artifacts.
- **Transcription:** [Basic Pitch](https://github.com/spotify/basic-pitch) (integrated,
  browser-native); [MT3](https://github.com/magenta/mt3) and the 2025 AMT challenge entrants
  for multi-instrument; purpose-built piano models hit
  [onset+pitch F1 > 0.97 on MAESTRO](https://arxiv.org/html/2603.27528v1).
- **"Whisper for music" — why we don't use it for notes:** Whisper is speech ASR. It's been
  adapted for **lyrics** ([LyricWhiz](https://arxiv.org/pdf/2306.17103),
  [separation-assisted lyrics transcription](https://arxiv.org/pdf/2506.15514)) and its
  *architecture* borrowed for [note/tab transcription](https://arxiv.org/html/2410.17209v1),
  but note-level error rates run 30–50% — well short of Guitar-Hero quality. Purpose-built
  piano transcription wins decisively.
