# vix2powered / slowframes

A personal bio and photography portfolio site, fully AI-coded. Built to bring together live presence, local telemetry, music previews, and Pixel 7 Pro photography in one dark, dot-matrix interface.

## What it features

- **Interactive dot-matrix hero**: A 3D-projected dot grid canvas that lifts under the cursor and ripples on click, paired with a toggleable name (`vix2powered` / `slowframes`) and a magnifying glass social dock.
- **Live Constanta weather & clock**: A real-time `Europe/Bucharest` clock synced over the network (`time.now` with a Cloudflare trace fallback and `24h` / `12h` toggle), paired with Open-Meteo weather (`°C` / `°F` toggle), wind bars, lunar phase rendering, and a solar horizon arc.
- **Discord & Spotify presence**: Live Discord status and listening/gaming activity via Lanyard REST and WebSocket updates. When listening on Spotify, it resolves a 30-second audio preview with play/pause/stop controls, a morphed vertical volume slider starting at 50%, and a 32-bar audio spectrum visualizer synced to playback.
- **Scroll scenes**: Four sections (`tech`, `gaming`, `music`, `photography`) animated with scroll-linked canvas transitions and reduced-motion fallbacks.
- **EXIF photography gallery**: Automatic extraction of focal length, aperture, shutter speed, ISO, camera model, and capture date for photos added to the gallery, without reading GPS location data.
- **Footer & views counter**: Social links, click-to-copy Discord username and email, and a persistent visitor counter tracked across sessions.

## How it was made

- **AI-coded workflow**: Designed, iterated, and built end to end through AI-assisted coding rather than hand-written boilerplate.
- **Frontend & motion**: React 19, TypeScript, Vite 8, Tailwind CSS 4, GSAP (`ScrollTrigger`, `SplitText`), and Lenis smooth scrolling, with dot-matrix typography (`Doto`) and sans-serif copy (`Bricolage Grotesque`).
- **Audio & Web APIs**: Web Audio API (`AudioContext` + `AnalyserNode`) for real-time frequency visualization, resolving 30-second Spotify previews via Spotify embed metadata through `/api/spotify-preview` on Node hosts or an optional Cloudflare Worker (`VITE_SPOTIFY_PREVIEW_API_URL`) for static hosting.
- **Telemetry & EXIF**: Open-Meteo API for weather data, `time.now` and Cloudflare trace for accurate timezone clock sync, Lanyard API for Discord/Spotify state, and `exifr` via a custom Vite virtual module for camera metadata.
- **Persistence**: Cloud Firestore (`site_stats/views`) with strict security rules allowing only public reads on the aggregate counter and single-step `+1` increments, paired with per-session deduplication in `sessionStorage`.
