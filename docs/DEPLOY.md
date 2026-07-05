# Deploying Keyfall

Keyfall is a **pure static site** — a Vite build with no server, database, or serverless
functions. Hosting cost is only static-file bandwidth, and every user downloads ~20–25 kB for
the MIDI experience (the TF.js/Basic-Pitch transcription weight is lazy-loaded, fetched only if
someone drops an audio file). That makes it cheap to host and trivial to scale on any CDN.

Your **code always lives on GitHub** (`mathmati/keyfall`). A host doesn't store your source — it
*connects* to the repo, runs `npm run build` on each push, and serves the resulting `dist/`
folder. You can run multiple hosts off the same repo at once.

Build settings (identical everywhere):

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| Node version | `20` (pinned in `.nvmrc`) |
| Install | `npm ci` / `npm install` (automatic) |

---

## Current: GitHub Pages

Already wired via `.github/workflows/deploy.yml` — pushes to `main` build and publish to Pages.

- **Live:** https://mathmati.github.io/keyfall/
- Works because `vite.config.js` sets `base: './'` (relative paths survive the `/keyfall/`
  subpath).
- **Caveat:** GitHub Pages has a **~100 GB/month soft bandwidth limit** and is meant for
  reasonable/non-commercial use. Fine for launch; if traffic approaches that, migrate (below).

---

## Recommended at scale: Cloudflare Pages

Same git-push-to-deploy model as GitHub Pages / Vercel, but on Cloudflare's network with
**unlimited free static bandwidth** — so even a viral spike (millions of users) costs **$0**.
You are *linking* the existing GitHub repo, not migrating any files.

### One-time setup (~2 minutes)

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** →
   **Pages** → **Connect to Git**.
2. Authorize the Cloudflare GitHub App (read access) and pick **`mathmati/keyfall`**.
3. Build settings — Cloudflare auto-detects **Vite**; confirm:
   - Framework preset: **Vite**
   - Build command: **`npm run build`**
   - Output directory: **`dist`**
   - (Node 20 is picked up from `.nvmrc`.)
4. **Save and Deploy.** First build takes ~1–2 min. You get a URL like
   `https://keyfall.pages.dev`, and every branch/PR gets its own preview URL automatically.

From then on: **push to GitHub → Cloudflare rebuilds and deploys.** Nothing else to manage.

### Config already in the repo

- `wrangler.toml` — declares the Pages output dir (`dist`).
- `.nvmrc` — pins Node 20.
- `public/_headers` — long-cache headers for fingerprinted `/assets/*` (Vite copies `public/*`
  into `dist/`, and Cloudflare reads `_headers` from the build root).

### Notes

- **No client-side router** → no SPA rewrite rules needed; it's a single `index.html`.
- **25 MB per-file limit** on Cloudflare Pages. The Basic Pitch model
  (`node_modules/@spotify/basic-pitch/model/*`, copied into `dist/model/` at build by
  `vite-plugin-static-copy`) is sharded well under that — no action needed, just be aware if a
  model is ever swapped for a larger one.
- **Custom domain:** Pages project → **Custom domains** → add your domain; if it's already on
  Cloudflare DNS the record is created for you.
- **YouTube play-along costs you nothing** — that traffic is served by Google, not your host.

### Retiring GitHub Pages (optional, later)

Running both is harmless. Once you're happy on Cloudflare and don't want a second live URL,
delete `.github/workflows/deploy.yml` (and optionally disable Pages in repo Settings) so you're
not double-deploying. The repo, history, and source stay exactly where they are — on GitHub.

---

## Cost cheat-sheet (10M monthly users, mostly MIDI)

| Host | Bandwidth model | Approx. cost |
|---|---|---|
| **Cloudflare Pages** | unlimited, free | **$0** |
| GitHub Pages | 100 GB/mo soft cap | throttled at scale |
| Vercel | metered (100 GB free, then ~$0.15/GB) | $20–hundreds |
| Netlify | metered (100 GB free, then ~$55/100 GB) | expensive at scale |

The client-side architecture is what makes this cheap: no compute, no per-request cost — just
cache-friendly files on a CDN.
