# vix2powered / slowframes

Personal portfolio and photography site built with React, TypeScript, Vite, Tailwind CSS, GSAP, and Lenis.

## Features

- **Interactive dot-matrix hero**: 3D-projected dot grid canvas with cursor repulsion and click ripples, toggleable `vix2powered` / `slowframes` display title, and magnifying social dock.
- **Constanta weather & clock**: `Europe/Bucharest` clock synced over the network (`24h` / `12h` toggle) with Open-Meteo weather (`°C` / `°F` toggle), wind bars, lunar phase rendering, and solar horizon arc.
- **Discord & Spotify presence**: Live Lanyard REST + WebSocket status, 30-second Spotify preview playback, volume control, and 32-bar Web Audio frequency visualizer.
- **Kinetic scroll scenes**: Pinned GSAP ScrollTrigger + SplitText scenes (`coding`, `gaming`, `music`, `photography`) with an interactive WebGL dot-field backdrop and `prefers-reduced-motion` fallbacks.
- **Favorite tracks shelf**: Top-6 Spotify shelf (`#songs`) with album-derived gradients, live preview resolution, duration preloading, and scrubbable audio players.
- **Responsive photography gallery**: Build-time `sharp` pipeline generating AVIF, WebP, and JPEG `800w` and `2000w` variants from `photos-original/`, EXIF camera metadata via `exifr` (with GPS stripped), Carousel and Grid views, and GSAP Flip lightbox.
- **Quotes & anonymous notes**: Variable-font pressure typography (`#quotes`) and an anonymous notes / song recommendation form (`#notes`) backed by rate-limited `/api/submissions` Discord webhook delivery.

## Setup

Requires Node.js 24+ and npm (uses `package-lock.json`).

```bash
npm ci
```

## Scripts

- `npm run dev` — Start Express + Vite dev server on port 3000
- `npm run typecheck` — Run TypeScript app typechecking
- `npm run lint` — Run Oxlint checks
- `npm test` — Run unit tests (`tests/portfolio.test.ts`)
- `npm run build` — Build production bundle and optimized gallery variants into `dist/`
- `npm start` — Serve production `dist/` and API routes via `server.ts`

## Static Hosting & Cloudflare Worker (GitHub Pages)

The repository deploys static `dist/` builds via `.github/workflows/deploy.yml`. Because GitHub Pages has no backend runtime, both dynamic Lanyard Spotify preview resolution and anonymous `#notes` delivery are handled by a single Cloudflare Worker:

1. **Unified Worker (`cloudflare-worker/spotify-preview-worker.js`)**
   - Handles both `GET /?trackId=...` (Spotify 30s preview URL lookup) and `POST /submissions` (anonymous note/song delivery to Discord; also accepts `POST /`).
   - Deploy via Cloudflare Dashboard or Wrangler (`npx wrangler deploy cloudflare-worker/spotify-preview-worker.js --name vix2powered-spotify-preview --compatibility-date 2025-01-01`).
   - Environment variables:
     - `DISCORD_WEBHOOK_URL` (secret, never `VITE_` prefixed) — your Discord channel webhook URL.
     - `ALLOWED_ORIGIN` (optional) — comma-separated extra origins allowed for `POST` submissions (in addition to `https://slowfr.github.io` and `localhost`/`127.0.0.1`).
   - On `POST` submissions, enforces origin allowlisting, 4KB body size limit, honeypot filtering, control-char stripping, mention neutralisation, and best-effort per-isolate rate limiting.

2. **GitHub Repository Variables** (`Settings → Secrets and variables → Actions → Variables`):
   - `SPOTIFY_PREVIEW_API_URL` — public `https://...workers.dev` URL for the Worker (injected as `VITE_SPOTIFY_PREVIEW_API_URL`).
   - `SUBMISSIONS_API_URL` — public `https://...workers.dev/submissions` URL for the same Worker (injected as `VITE_SUBMISSIONS_API_URL`). When unset in a static production build, `#notes` displays `"notes are unavailable right now"` instead of attempting a broken request.
