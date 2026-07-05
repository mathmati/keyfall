# Agent Brief — Phase 4: YouTube play-along, matured

**Audience:** a capable coding agent (Opus-class), optionally with sub-agents.
**Prereq reading:** `docs/ROADMAP.md`, `src/youtube.js`, `src/game.js` (`now()` and the `G.yt`
state block), `index.html` (Setup dock YouTube section), `src/main.js` (offset wiring).

## Frame it correctly first

YouTube in Keyfall is **not a transcription path** and must not be sold as one. The video
supplies **audio**; a separately-loaded **MIDI supplies the notes**. It's a play-along
backdrop — a convenience feature. Everything below makes that convenience smoother; none of it
turns YouTube into an "any song → chart" pipeline (that's Phase 3).

## What it does today

`src/youtube.js` loads the IFrame API, plays the video behind a dim overlay
(`#ytwrap` / `#ytdim`), and polls `getCurrentTime()` every 250ms. `game.js#now()` derives the
game clock from the video's time minus a **manually set offset** (`G.yt.offset`), nudged live
with `[` / `]`. The user must: find a MIDI, load the video, and hand-align the offset. That
last part is the friction.

## Goals — reduce the friction, in priority order

1. **Auto-alignment assist.** Replace pure manual offset-hunting with a smarter first guess and
   easier fine-tuning:
   - Detect the first strong onset in the video's audio and align it to the MIDI's first note
     as an initial offset guess, *or*
   - Provide a "tap to sync" affordance (user taps on beat 1) that sets the offset, *or*
   - A live drift indicator so the user can see alignment quality while nudging.
   Pick the lightest approach that meaningfully cuts setup time. Manual nudge (`[`/`]`) stays as
   the fallback.
2. **Persist offsets per video.** Key by YouTube video ID (+ optionally the MIDI's identity) in
   `localStorage`, so returning to a song restores its offset. `ytId()` in `src/youtube.js`
   already extracts the ID.
3. **Tighten the clock.** The 250ms poll + linear interpolation in `now()` can drift. Evaluate a
   higher poll rate or a smoothing/resync step to keep notes visually locked to the audio,
   especially after seeks/pauses. Don't regress the existing interpolation for normal playback.
4. **UX clarity.** Make the Setup-dock YouTube section state plainly: "Video supplies the audio;
   your MIDI supplies the notes." Improve load/ready/error feedback (the current sandbox-blocked
   toast is the only signal). Guard against loading a video with no MIDI chart present.

## Constraints

- **Vanilla JS + Canvas 2D + the existing IFrame API.** No new deps.
- **Keep the transparent-backdrop contract:** when `G.yt.active`, the canvas backdrop stays
  transparent so the video shows through (see the `!G.yt.active` branch in `renderer.js#draw`).
- **Don't touch the timing/scoring engine or chart format.** You may extend the `G.yt` state
  block and `now()`'s clock derivation, but Play/Watch judging must stay correct.
- Respect the legal stance in the README: Keyfall bundles/hotlinks no copyrighted content; the
  user brings their own video link and MIDI. Don't add content fetching/scraping.
- `npm run build` and `npm test` pass.

## Acceptance criteria

- A returning user gets their previous offset for a known video automatically.
- First-time alignment is meaningfully faster than blind offset-hunting (auto-guess or
  tap-to-sync gets within a nudge or two).
- Notes stay locked to audio through play/pause/seek without visible drift.
- Copy makes it unambiguous that this is play-along (audio) + your MIDI (notes), not
  transcription.
- No regression to the MIDI-only or audio-import paths.

## Non-goals

- Not a transcription feature. No "chart from the video's audio" here — that's Phase 3, and even
  there it's separation→transcription of an audio *file*, not the YouTube stream.
- No downloading/ripping of YouTube audio or video.
