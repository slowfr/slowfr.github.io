# Rebuild Prompt: vix2powered / slowframes Portfolio

Build this repository from an empty folder as a complete Vite + React 19 + TypeScript portfolio. Do not use the existing project files as scaffolding; recreate the architecture and behavior from this specification exactly. The result must be visually and behaviorally equivalent to the current finished implementation, with real source data and no invented content.

The working shell is Windows PowerShell 5.1. Never use `&&` to chain commands in documentation or validation instructions. Run Vite and npm commands as separate lines. Do not create `tailwind.config.js`; Tailwind CSS v4 is configured through `src/index.css` and `@tailwindcss/vite`.

## 1. Repository and package setup

Create the following package manifest:

```json
{
  "name": "dotmatrix22222",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "lint": "oxlint",
    "typecheck": "tsc --noEmit -p tsconfig.app.json",
    "preview": "vite preview"
  },
  "dependencies": {
    "@fontsource-variable/bricolage-grotesque": "^5.3.0",
    "@fontsource-variable/doto": "^5.3.0",
    "@gsap/react": "^2.1.2",
    "@tailwindcss/vite": "^4.3.5",
    "gsap": "^3.15.1",
    "lenis": "^1.3.29",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "tailwindcss": "^4.3.5"
  },
  "devDependencies": {
    "@types/node": "^26.6.6",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.0",
    "exifr": "^7.1.3",
    "oxlint": "^1.94.0",
    "typescript": "~7.0.2",
    "vite": "^8.4.0"
  }
}
```

The lockfile is npm lockfile v3. Use npm installs and preserve the package ranges above.

Create these TypeScript configurations.

`tsconfig.json`:

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}
```

`tsconfig.app.json`:

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023", "DOM"],
    "module": "esnext",
    "types": ["vite/client"],
    "allowArbitraryExtensions": true,
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
```

`tsconfig.node.json`:

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023"],
    "types": ["node"],
    "skipLibCheck": true,
    "moduleResolution": "nodenext",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["vite.config.ts"]
}
```

Create `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

This repository's exact `.oxlintrc.json` plugin array is `["react", "typescript", "oxc"]`.

Create `.gitignore` with these entries:

```gitignore
# Logs
logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
lerna-debug.log*

node_modules
dist
dist-ssr
*.local

# Editor directories and files
.vscode/*
!.vscode/extensions.json
.idea
.DS_Store
*.suo
*.ntvs*
*.njsproj
*.sln
*.sw?
```

The exact `index.html` document is:

- `<html lang="en">`
- UTF-8 meta
- `/favicon.svg` as an SVG favicon
- viewport `width=device-width, initial-scale=1.0`
- title `vix2powered - slowframes`
- root element `<div id="root"></div>`
- module script `/src/main.tsx`

`public/favicon.svg` is the supplied Vite-style SVG asset. It is not brand art; do not replace it with terminal graphics or invented artwork.

Place real Pixel 7 Pro photos inside `public/photos/`. Do not generate placeholders or fake stock photography. Preserve real filenames and EXIF data. The current public photo set contains:

- `34305.jpg`
- `34420.jpg`
- `34474.jpg`
- `35291.jpg`
- `35462.jpg`
- `36173.jpg`
- `36218.jpg`

The rebuild must work when that directory is empty too: scan to an empty array and display `No photos yet.`.

## 2. Vite configuration

Use this `vite.config.ts`:

```ts
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { pixelGalleryPlugin } from './vite-plugin-pixel-gallery.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), pixelGalleryPlugin()],
})
```

There is no `tailwind.config.js`.

## 3. Pixel-gallery Vite plugin

Create `vite-plugin-pixel-gallery.ts` exactly as a build-time/file-watching plugin that exports `pixelGalleryPlugin(): Plugin`.

It must:

- use Node `fs` and `path`
- import `exifr`
- import `Plugin` as a type
- define `virtual:pixel-gallery` as `VIRTUAL_ID`
- resolve it to `\0virtual:pixel-gallery`
- accept image extensions `jpe?g`, `png`, `webp`, or `avif`, case-insensitive
- resolve `photosDir` with `path.resolve(process.cwd(), 'public/photos')`
- scan and sort filenames lexically
- map each file to an asynchronous EXIF record
- request only these EXIF fields:

```text
Model
FocalLength
FocalLengthIn35mmFormat
FNumber
ExposureTime
ISO
DateTimeOriginal
ExifImageWidth
ExifImageHeight
```

- set `gps: false`
- prefer `FocalLengthIn35mmFormat` but reproduce the plugin's actual field fallback order: `FocalLengthIn35mmFormat ?? FocalLength`
- format focal length as integer millimeters, for example `24mm` or `117mm`
- format aperture as `f/1.9`, trimming `.0`
- format shutter:

```ts
function formatShutter(exposure?: number): string | null {
  if (!exposure) return null
  if (exposure >= 1)
    return `${exposure.toFixed(1).replace(/\.0$/, '')}s`
  return `1/${Math.round(1 / exposure)}s`
}
```

- format ISO as `ISO ${ISO}`
- join available photo specs with ` · `
- use camera fallback `Pixel 7 Pro`
- format `DateTimeOriginal` using:

```ts
new Date(exif.DateTimeOriginal).toLocaleDateString('en-US', {
  month: 'short',
  year: 'numeric',
})
```

- return width and height from EXIF or `null`
- return:

```ts
{
  id: `photo-${index + 1}`,
  filename,
  src: `/photos/${encodeURIComponent(filename)}`,
  camera: exif?.Model || 'Pixel 7 Pro',
  specs: specs.join(' · '),
  date,
  width,
  height,
}
```

- export `pixelPhotos` as JSON via virtual-module `load()`
- in `configureServer`, add `public/photos` to the watcher
- on `add` or `unlink`, invalidate the resolved virtual module and send a full reload over `server.ws`
- never return guessed URLs or fabricated EXIF data

In `src/vite-env.d.ts`, declare:

```ts
/// <reference types="vite/client" />

declare module 'virtual:pixel-gallery' {
  export interface PixelPhoto {
    id: string
    filename: string
    src: string
    camera: string
    specs: string
    date: string | null
    width: number | null
    height: number | null
  }

  export const pixelPhotos: PixelPhoto[]
}
```

## 4. Strict content boundaries

The only identity text is:

- `vix2powered`
- `slowframes`

The only disciplines are exactly:

- `coding`
- `gaming`
- `music`
- `photography`

The hero copy is exactly `coding, gaming, music, photography`.

Photography copy is factual only:

- gallery heading `photos`
- gallery subcopy `Shot on a Pixel 7 Pro.`
- real EXIF metadata only
- no testimonials, bios, fake client names, fake portfolio claims, fake status indicators, or stock-photo substitutes

The only social links are exactly:

```ts
export interface SocialLink {
  label: 'Instagram' | 'TikTok' | 'Discord' | 'Spotify'
  href: string | null
  copyText?: string
}

export const socialLinks: SocialLink[] = [
  { label: 'Instagram', href: 'https://www.instagram.com/fearfourever' },
  { label: 'TikTok', href: 'https://www.tiktok.com/@numaiambere' },
  { label: 'Discord', href: null, copyText: 'numaiambere' },
  { label: 'Spotify', href: null },
]
```

- Instagram opens the real profile in a new tab.
- TikTok opens the real profile in a new tab.
- Discord is a button, not a fabricated invite link. It copies `numaiambere`.
- Spotify is disabled and has no link while `href` is null.
- Never invent a replacement Spotify URL or Discord invite.

## 5. Visual system

Use Tailwind CSS v4 with:

```css
@import "tailwindcss";
```

Define the theme in `src/index.css`:

```css
@theme {
  --font-display: 'Doto Variable', monospace;
  --font-sans: 'Bricolage Grotesque Variable', system-ui, sans-serif;

  --color-base: #09090b;
  --color-surface: #111113;
  --color-line: #222226;
  --color-ink: #f4f4f0;
  --color-muted: #a1a1aa;
  --color-accent: #d71921;

  --radius-card: 8px;
}
```

Exact base rules:

- `html`: `background-color: var(--color-base); color-scheme: dark`
- `body`: base background, ink color, Bricolage Grotesque system fallback, antialiased, optimized legibility
- selection: accent background and ink foreground
- focus-visible: 2px accent outline with 2px offset

Strict design rules:

- exactly two fonts:
  - Doto Variable for display and Doto headings
  - Bricolage Grotesque Variable for body copy
- primary ink `#F4F4F0`
- muted text `#A1A1AA`
- base `#09090B`
- surface `#111113`
- border line `#222226`
- one accent `#D71921`
- use the accent sparingly: hover/focus states, active view, active sun marker
- one corner radius: `8px`
- 4-point-like spacing values: `4px, 8px, 12px, 16px, 24px, 32px, 48px, 64px, 96px`
- no drop shadows
- no radial glows
- no 3D blob illustrations
- no emoji or decorative pill badges
- no fake terminal syntax or fake system labels
- no centered-everything compositions
- left-align the main editorial columns
- no invented status labels or counters
- no extra eyebrow labels above headings
- no idle decorative spinning
- maximum two main CTAs in the hero
- body text contrast must remain high

The site also has an `.optical-glass` component style. It is limited to the telemetry cluster and the hero Spotify control and certain scroll-scene surfaces. It is:

```css
.optical-glass {
  position: relative;
  background-color: rgba(18, 18, 24, 0.26);
  -webkit-backdrop-filter: blur(5px) saturate(1.6);
  backdrop-filter: blur(5px) saturate(1.6);
}

.optical-glass::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  padding: 1px;
  pointer-events: none;
  background: linear-gradient(
    135deg,
    rgba(244, 244, 240, 0.34) 0%,
    rgba(244, 244, 240, 0.12) 45%,
    rgba(244, 244, 240, 0.06) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
}

.optical-glass-interactive {
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.optical-glass-interactive:hover {
  background-color: rgba(24, 18, 22, 0.34);
}

.optical-glass-interactive:hover::before {
  background: linear-gradient(
    135deg,
    rgba(215, 25, 33, 0.72) 0%,
    rgba(215, 25, 33, 0.34) 48%,
    rgba(215, 25, 33, 0.18) 100%
  );
}
```

The `.optical-glass` rim is a technical mask rather than a decorative gradient surface. Do not expand it into full-card gradients, radial glows, or multi-color glass. The only allowed blur is this restrained hero/scene glass and the full-screen photo lightbox blur.

## 6. Font loading and application shell

Import both variable-font packages in `src/main.tsx`:

```ts
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/doto'
```

Then import React StrictMode, `createRoot`, `App`, `SmoothScrollProvider`, and `./index.css`.

Render:

```tsx
<StrictMode>
  <SmoothScrollProvider>
    <App />
  </SmoothScrollProvider>
</StrictMode>
```

The top-level app order is:

```tsx
<main>
  <DotSurfaceHero />
  <ScrollScenes />
  <PixelGallery />
</main>
<FooterLinks />
```

## 7. GSAP registration

Create `src/lib/gsap.ts` and register plugins once:

- `useGSAP`
- `ScrollTrigger`
- `SplitText`
- `Flip`
- `Draggable`
- `InertiaPlugin`

Export `Draggable`, `Flip`, `gsap`, `InertiaPlugin`, `ScrollTrigger`, and `SplitText`. Do not register plugins again in components.

## 8. Lenis smooth scroll

Create `SmoothScrollProvider`:

- instantiate Lenis with `{ anchors: true }`
- keep a module-level `activeLenis: Lenis | null`
- export `getLenis()`
- register `lenis.on('scroll', ScrollTrigger.update)`
- add a gsap ticker callback:

```ts
const tick = (time: number) => lenis.raf(time * 1000)
gsap.ticker.add(tick)
gsap.ticker.lagSmoothing(0)
```

The cleanup must:

- remove the ticker callback
- destroy Lenis
- clear `activeLenis` if it still points to the instance

Every full-screen lightbox open must stop Lenis, restoring body overflow behavior and Lenis afterward. If Lenis is absent, use `document.body.style.overflow = 'hidden'` and restore the previous overflow value on cleanup.

## 9. Hero dot-matrix canvas

Create `DotSurfaceHero` with:

- one `<section ref={rootRef}>`
- `relative min-h-svh w-full select-none overflow-hidden bg-base`
- an absolute full-size canvas
- relative max-width `6xl` grid
- desktop content: `lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]`
- mobile one-column layout
- main section padding: `py-16`, `px-6`; medium `px-12 md:py-24`
- desktop gap `lg:gap-10`
- mobile/desktop gap `gap-12`

Desktop hero title class:

```text
font-display
text-[clamp(1.875rem,9.2vw,4.5rem)]
leading-[0.9]
tracking-tight
text-ink
lg:text-[clamp(3.25rem,4.9vw,6.25rem)]
```

Mobile title is deliberately smaller than the original large-hero implementation so both identities remain visible without horizontal overflow. Preserve `whitespace-nowrap` on both title spans. Names toggle inside a CSS grid:

- `vix2powered`
- `slowframes`

The title button:

- cursor pointer
- text aligned left
- select-none
- `aria-label` switching between the two names
- click toggles which name is active

Hero copy:

```text
coding, gaming, music, photography
```

Use a max width of `md`, Bricolage, 16px, relaxed leading, muted text, `mt-6`.

The hero has exactly two CTAs:

1. `Photos`: solid ink button, `bg-ink`, ink text in the dark variable, `px-6`, `min-h-12`, accent hover.
2. `Spotify`: if a real link exists in `socialLinks`, target blank/noreferrer and apply `.optical-glass` plus `.optical-glass-interactive`; otherwise disable and show the Spotify label in muted text.

No third hero button is allowed.

### Dot canvas constants

Use:

- `TAU = Math.PI * 2`
- rest RGB `[39, 39, 42]`
- ink RGB `[244, 244, 240]`
- accent RGB `[215, 25, 33]`
- ripple speed `760`
- ripple starting radius `44`
- ripple Gaussian width `42`
- ripple height limit `56`
- camera Z `900`
- focal length `780`
- maximum pointer lift `120`
- lift radius `Math.max(140, Math.min(width, height) * 0.24)`
- max DPR `2`
- perspective/ease delta clamp `0.05`
- rotational easing coefficient `1 - exp(-delta * 8)`

On resize:

- read canvas bounds
- set CSS backing buffer to `width * dpr` and `height * dpr`
- set context transform to DPR
- spacing:

```ts
Math.round(
  Math.min(46, Math.max(28, Math.min(width, height) / 26)),
)
```

- overscan every axis generously:

```ts
cols = Math.ceil((width * 3.2) / spacing)
rows = Math.ceil((height * 3.2) / spacing)
```

Place the grid with centers based on `(col - (cols - 1) / 2) * spacing` and `(row - (rows - 1) / 2) * spacing`.

Projection:

```ts
const y1 = y * cosX - z * sinX
const z1 = y * sinX + z * cosX
const x2 = x * cosY + z1 * sinY
const z2 = z1 * cosY - x * sinY
const scale = focal / Math.max(1, z2 + camZ)

return {
  x: cx + x2 * scale,
  y: cy + y1 * scale,
  scale,
}
```

Pointer tilt is deliberately subtle:

```ts
targetRotY = ((pointerX / rect.width) * 2 - 1) * 0.12
targetRotX = -((pointerY / rect.height) * 2 - 1) * 0.1
```

Reset rotation to 0 on pointer leave.

Pointer lift:

- transform local pointer to root/canvas coordinates
- activate only for pointer movement
- for each projected rest point, calculate distance to pointer
- inside lift radius, compute:

```ts
falloff = 1 - distance / liftRadius
lift = maxLift * falloff * falloff
```

Draw dots using 1 to `point.scale * 2` radius. Color at rest is near-surface, turning toward ink as lift rises and toward accent with ripple impulse.

### Hero smooth click ripples

On pointer down, push a ripple object:

```ts
interface Ripple {
  x: number
  y: number
  age: number
  maxDist: number
}
```

Calculate `maxDist` as the maximum corner distance from the click to one of the four viewport corners.

For each ripple:

```ts
const radius =
  ripple.age * RIPPLE_SPEED + RIPPLE_START_RADIUS
const distance =
  Math.hypot(rest.x - ripple.x, rest.y - ripple.y) - radius
const envelope =
  Math.exp(-(distance * distance) / (2 * RIPPLE_WIDTH * RIPPLE_WIDTH))
const decay =
  1 - Math.min(1, radius / reach) * 0.72
impulse += envelope * decay
```

Convert total impulse to z-height:

```ts
z = lift + Math.min(RIPPLE_HEIGHT, impulse * RIPPLE_HEIGHT)
```

Remove a ripple once its radius exceeds `maxDist + 90`. Keep no more than four ripples.

At 100% zoom, the overscan and restrained rotations must ensure no visible plane corner or edge can slice through the viewport. Recheck after resizing and while the pointer is pushed into every corner.

Use `ResizeObserver` on the canvas and `IntersectionObserver` is not needed for this always-visible hero. Reduced-motion users receive a static painted frame and no animation loop.

The DPR buffer must never exceed 2.

### Hero entrance sequence

On initial load, outside reduced motion, run one GSAP timeline:

- `canvas`: opacity/visibility 0 to 1 and scale `1.025` to `1`, duration `0.85`, `power3.out`
- title: 0 to 1 and y `18` to `0`, duration `0.72`, position `0.12`
- copy: 0 to 1 and y `12` to `0`, duration `0.56`, position `0.27`
- CTA cluster: 0 to 1 and y `10` to `0`, duration `0.5`, position `0.38`
- telemetry cluster: 0 to 1 and y `14` to `0`, duration `0.68`, position `0.32`

Use `gsap.timeline({ defaults: { ease: 'power3.out' } })`. Reduced-motion mode must skip all entrance transforms and show the settled layout immediately.

### Hero title SplitText behavior

Both title spans are SplitText on `document.fonts.ready`.

- split both names with `{ type: 'chars' }`
- set every character's font variation settings:

```ts
char.style.fontVariationSettings =
  '"wght" var(--wght, 300)'
```

- initialize GSAP custom property `--wght` to `300`
- use `gsap.quickTo(character, 'y', { duration: 0.22, ease: 'power3.out' })`
- use `gsap.quickTo(character, '--wght', { duration: 0.22, ease: 'power3.out' })`

Measure each character center and half dimensions on setup and window resize.

On hero pointer movement:

- outside a character's `cw * 0.65` horizontal threshold or `ch * 0.55` vertical threshold, reset y and weight
- calculate:

```ts
strength =
  1 - Math.min(1, Math.hypot(dx, dy) / (mover.cw * 0.9))
```

- y becomes `-24 * strength`
- weight becomes `300 + 600 * strength`

This is a subtle repulsion/bounce effect. Reset to y `0`, weight `300` on leave.

On name toggle:

- alternate active ref `0/1`
- immediately kill active title tweens
- set the hidden name opacity `0`, y `0`
- reset character motion
- with reduced motion, set the shown name opacity `1`, y `0`
- otherwise fade and translate shown name from opacity `0`, y `10` to opacity `1`, y `0` over `0.22`, `power2.out`, with `overwrite: true`

Always revert every `SplitText` instance on cleanup and detach every event listener. Wait for fonts before setup to avoid split-width jumps.

## 10. Constanța telemetry cluster

Create `src/components/ConstantaWeather.tsx`.

Use exact Open-Meteo endpoint:

```text
https://api.open-meteo.com/v1/forecast?latitude=44.1807&longitude=28.6343&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&daily=sunrise,sunset&timezone=Europe%2FBucharest
```

This endpoint has no API key. Use `Europe/Bucharest`.

Fetch immediately, refresh every 15 minutes, and update a live clock every second. Abort in-flight fetch on unmount and avoid setting state after unmount.

Parse only finite numbers. The fallback for each unavailable field is `null`.

Open-Meteo fields:

- `temperature_2m`
- `apparent_temperature`
- `weather_code`
- `wind_speed_10m`
- `daily.sunrise[0]`
- `daily.sunset[0]`

Extract local sunrise/sunset with `T` matching and return `HH:mm`; for example `07:19` and `16:28`.

On fetch failure or parse failure, render silent unavailable formatting:

- temperature `--.-°C`
- condition `—`
- feels like `—`
- wind `—`
- sunrise/sunset `—`

Keep live clock and deterministically calculated moon state available even offline.

The cluster is a `div[data-hero-weather]` with:

- `.optical-glass`
- `overflow-hidden`
- `rounded-card`
- all four outer corners rounded by the same 8px radius
- two-column nested CSS grid
- each module separated with `border-ink/10`

The cluster tilt is pointer-reactive, but only for mouse pointers and only outside reduced-motion:

- perspective `900`
- transform origin `center`
- `quickTo(rotationX, { duration: 0.45, ease: 'power3.out' })`
- `quickTo(rotationY, { duration: 0.45, ease: 'power3.out' })`
- X tilt `((localY / height) - 0.5) * -2`
- Y tilt `((localX / width) - 0.5) * 2`
- reset both rotations to zero on leave

All four module borders are clipped by `overflow-hidden` around the outer container. No module is allowed to flatten the top-left outer corner.

### Odometer temperature

Format the live temperature using exactly one decimal and to a stable string:

```ts
weather.temperature.toFixed(1)
```

Use a Unicode minus sign `−` rather than the ASCII minus for display. Strip the negative sign before splitting and render:

- a separate minus span if negative
- each whole digit in an individual 10-digit vertical reel
- a literal decimal point
- each fraction digit in an individual 10-digit vertical reel
- degree C label

Each reel:

- `height: 1em`
- width `0.58em`
- shrink-0
- overflow hidden
- Doto
- ten child spans of exactly `h-[1em]`
- transform to `-${digit * 10}%`, not to an arbitrary pixel distance

The reel has `data-odometer-roll={digit}` and on weather value arrival GSAP:

- starts from y `0`, yPercent `0`
- ends y `0`, yPercent `-digit * 10`
- delay `index * 0.035`
- duration `0.55`
- ease `power2.out`

Do not add per-digit border lines. Do not let unreplaced characters leave blank trailing slots.

Fallback temperature text is exactly `--.-°C`.

Temperature card:

- heading `Temperature & weather`
- heading Bricolage 12px muted
- live temperature Doto
- mobile size `clamp(1.5rem,7.5vw,2rem)`
- desktop size `clamp(2.25rem,3.6vw,3rem)`
- condition text 14px
- weather labels:

```text
0 = Clear
1-2 = Partly cloudy
3 = Overcast
4-48 = Fog
49-57 = Drizzle
58-67 = Rain
68-77 = Snow
78-82 = Showers
83-86 = Snow showers
87-99 = Thunderstorm
```

Condition fallback is `—`.

Feels-like text is exactly `Feels like <value>°C` with no Wind text in this card.

Temperature and Moon modules share the top row. Temperature and Sunrise share the left column. Moon and Time share the right column.

Module padding is `p-4` mobile and `sm:p-5`.

### Moon phase

Calculate client side from the live JavaScript Date and UTC Jul 29.530588853-day lunation math:

```ts
const julianDate =
  date.getTime() / 86_400_000 + 2_440_587.5

const phase =
  (((julianDate - 2_451_550.1) / 29.530588853) % 1 + 1) % 1

const illumination =
  (1 - Math.cos(phase * Math.PI * 2)) / 2
```

Names by exact thresholds:

- `< 0.03` or `>= 0.97`: `New moon`
- `< 0.22`: `Waxing crescent`
- `< 0.28`: `First quarter`
- `< 0.47`: `Waxing gibbous`
- `< 0.53`: `Full moon`
- `< 0.72`: `Waning gibbous`
- `< 0.78`: `Last quarter`
- otherwise `Waning crescent`

Render a 80x80 SVG moon with:

- dark 27px disc at `#222226`
- a white 27px illuminated path
- exact spherical terminator geometry using `Math.PI` and `Math.cos`
- an external 32px monochrome ring
- white ring `strokeDasharray` proportional to actual illumination
- subtle crater/surface strokes in `#09090B` at low opacity
- no circles-as-dots or sparse dotted moon graphic

For the exact phase disc path:

- at illumination below `0.001`, draw no illuminated path
- at illumination above `0.999`, draw a full circle
- otherwise:

```ts
const cosine = Math.cos(phase * Math.PI * 2)
const waxing = phase < 0.5
const outerSweep = waxing ? 1 : 0
const terminatorSweep =
  waxing ? Number(cosine < 0) : Number(cosine > 0)
const terminatorRadius =
  Math.abs(cosine) * radius
```

Use the resulting outer/inner SVG arcs as the illuminated disc.

Moon SVG size is `h-12 w-12` mobile and `sm:h-[76px] sm:w-[76px]`.

The Moon card heading is `Moon phase`. Moon name is 12px mobile and 14px medium. Illumination percentage is Doto, 16px mobile and 18px medium, semibold, ink-colored for high scanability. No illumination text may be low-muted gray.

On extra-narrow mobile widths under 380px, stack the moon graphic above its label. Otherwise place them side by side.

### Sunrise and sunset

Convert local Constanța clock to minute of day using:

```ts
new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Bucharest',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
}).formatToParts(date)
```

Parse sunrise and sunset `HH:mm` to start/end minute values. If sunrise/sunset are missing or invalid, no sun marker.

Daylight state:

- if current minute is between sunrise and sunset, `isDay: true`
- compute smooth progress `(current - start) / (end - start)`
- if before sunrise or after/equal sunset, `isDay: false`

Do not clamp night to a left-edge red tick. Night mode shows text `Night`, and no red tick.

Daylight mode shows text `Daylight`, and the red `#D71921` marker moves smoothly across the track with `left: progress * 100%`, class transition `duration-1000 ease-out`.

The scale is a 1px line in 25% opacity, with tick marks at `0`, `25`, `50`, `75`, `100` percent. Each tick is 8px tall and 1px wide.

Use clean `Sunrise` and `Sunset` labels with their exact live `HH:mm` values, with fallback `—`.

### Constanța local time

The live display uses `en-GB`, `Europe/Bucharest`, `hour/minute/second`, `h23`, for example `00:42:41`.

It is Doto, tabular-nums, ink, with responsive sizes:

```text
clamp(1.125rem,5.4vw,1.6rem)
sm:clamp(1.65rem,3vw,2.25rem)
```

Place `Wind <km/h>` in this card only, not in the temperature card.

Wind dot bars:

- six bars
- heights `[4, 6, 8, 10, 8, 6]`
- width `4px`
- 1px radius
- active bars `bg-ink/75`
- inactive bars `bg-ink/25`
- wind level = clamp(wind km/h / 45, 0, 1)
- active count = round(windLevel * bar count)
- while offline, height `3px`
- otherwise height = `baseHeight * (0.45 + windLevel * 0.55)`
- bar height/background transitions `500ms ease-out`

## 11. Pinned ScrollScenes

Create `ScrollScenes` with:

- local active index state
- local reduced-motion state
- scene refs array
- section pin height `h-svh`
- base background
- horizontally overflowing content hidden
- max-width `6xl`, horizontal padding `px-6 md:px-12`

On reduced-motion:

- do not create a pinned timeline
- render four stacked sections
- section width max `6xl`
- top border
- horizontal padding `px-6`
- vertical `py-16 md:py-24`
- no pinning or snap
- render each `SceneBody` with `active`

On normal motion:

- pin the section at `top top`
- `end += scenes.length * min(340, round(innerHeight * 0.36))`
- `pin: true`
- `scrub: 0.12`
- `anticipatePin: 1`
- `invalidateOnRefresh: true`
- no idle decorative motion

GSAP timeline:

- defaults `ease: none`, `duration: 1`
- slices = 3
- hold = `0.85`
- total = `slices + hold`
- start all scenes invisible and y `0`
- set first scene visible

For each incoming scene:

- outgoing scene at timeline position `i + 0.22`: y `-24`, opacity 0, duration `0.36`, `power2.in`
- incoming scene at position `i + 0.58`: from y `24`, opacity 0 to y `0`, opacity 1, duration `0.36`, `power2.out`

Comment and preserve these timing plateaus:

```text
22% hold
exit 22%-58%
enter 58%-94%
settle to 100%
```

After the final scene, hold empty timeline duration `0.85`.

Snap points:

```ts
[
  ...Array.from({ length: slices + 1 }, (_, i) => i / total),
  1,
]
```

- `directional: true`
- `inertia: false`
- duration `{ min: 0.14, max: 0.25 }`
- delay `0.12`
- ease `power2.out`

Active index calculation:

```ts
const next = Math.min(
  slices,
  Math.floor(self.progress * total + 0.42),
)
```

At the top of the pinned section, show four 8px square progress indicators with 8px gap:

- active: accent fill and accent border
- inactive: surface fill and line border
- 8px standardized radius

The scene body layout at medium and above:

- 0.9fr text / 1.1fr surface
- grid gap `16`
- medium gap `md:gap-16`
- text column max `max-w-md`

Mobile:

- one column
- gap `8`
- surface height `260px`
- medium surface height `380px`

Heading:

```text
font-display
text-[clamp(2.5rem,6vw,5rem)]
leading-[0.9]
tracking-tight
text-ink
```

Copy:

```text
font-sans
text-base
leading-relaxed
muted
mt-4
max-w-sm
```

Scene surface dimensions use `.optical-glass`, 8px radius, overflow hidden, and no card shadow.

### Coding surface

- canvas on `.optical-glass`
- DPR resize
- run canvas only when active and visible
- reduced motion stops it
- stop on IntersectionObserver exit
- seed nodes once per width/height
- 18 to 40 nodes based on area:

```ts
count = max(18, min(40, round(width * height / 9000)))
```

- distribute nodes with angle `i * 2.399963`
- radius `sqrt((i + 0.5) / count)`
- coordinate center at x radius width `0.44`, y radius height `0.42`
- pointer within 140px drives node heat
- connect only node pairs within 96px
- line opacity `0.14 + strength * 0.5`
- inactive node mix rest `[58,58,64]` and ink
- above heat `0.55`, node becomes accent
- node radius `2 + heatT * 3`

No fake terminal code appears.

### Gaming surface

- `.optical-glass` surface
- dot tile 24px by 24px
- dot SVG circle 1px in `#f4f4f0` at 12% opacity
- center 64px by 64px puck
- puck border 50% ink
- base background
- crosshair spans inside the puck
- accent inset border
- GSAP Draggable on x/y
- bounds equal to card
- dragging grid moves opposite at `-0.18` x and y
- on release:
  - reduced motion: snap puck and grid to zero
  - normal: puck and grid return to zero over `0.7`, puck `back.out(1.4)`, grid `power2.out`
- kill Draggable on cleanup

### Music surface

- canvas, DPR sized
- pointer x normalized from `-1` to `1`
- pointer y normalized `0.5`
- pulse decays `dt * 2.2`
- 24 to 32 columns based on width
- 12 dot rows
- level = `0.09 + near * 0.7 * (0.35 + state.y * 0.65) + hit * 0.55`, capped at 1
- Gaussian pointer near = `exp(-((px-state.x)^2)/0.02)`
- pointer pulse hit = `pulse * exp(-((px-pulseX)^2)/0.09)`
- only draw rows below/equal level
- dot radius `1.6 + t * 0.8`
- use accent only for a strong pulse in the upper region
- pointer down sets pulse `1`
- stop canvas for reduced motion

### Photography surface

- `<a href="#photos" aria-label="Open the photo gallery">`
- 260px mobile / 380px medium surface
- `.optical-glass` plus `.optical-glass-interactive`
- nested frames at inset 6, inset 12, and a centered 96px reticle
- no drop shadow
- pointer movement maps to normalized `-1..1`
- outer frame x/y move `nx * -8`, `ny * -8`
- inner frame x/y move `nx * -16`, `ny * -16`
- reticle x/y move `nx * 26`, `ny * 26`
- durations `0.6` outer/inner and `0.5` reticle
- easing `power3.out`
- leave returns all elements to zero
- reduced motion receives no pointer transforms

## 12. Pixel gallery

Create `PixelGallery` with view state `grid | rail`, open image index state, refs for gallery, overlay, image, controls, viewport, and rail track.

Use real `pixelPhotos` only.

Header:

- flex wrap, align end, justify between
- gap 6
- photos title Doto `clamp(2.5rem,6vw,4.5rem)`, 0.9 leading
- subcopy `Shot on a Pixel 7 Pro.` 16px muted
- Grid/Rail controls in a 8px gap
- control min height `44px`
- 8px radius
- active: accent border, surface background, accent text
- inactive: line border, surface background, muted text

### Gallery layout details

The actual current source implementation uses CSS multi-column layout for the grid branch:

```tsx
<div className="mx-auto mt-12 w-full max-w-6xl columns-1 gap-6 px-6 md:columns-2 md:px-12">
```

Each figure uses `break-inside-avoid`, `mb-6`. Mobile is one column. Medium and above is two CSS columns.

For a faithful rebuild that also avoids CSS-column balancing/order and provides a robust two-column masonry composition, the rebuild target should use two explicit flex columns in the DOM rather than Tailwind `columns-*`; distribute real photos alternating or with measured-height balancing. The visual goal is a true two-column masonry with no vertical whitespace jumps and no CSS-column reading-order surprises.

The most important exact visual behavior is:

- real image width fills its column
- metadata directly below
- 24px horizontal gap
- 24px vertical figure gap
- one column below 768px
- two columns at `md`

Do not replace photos with fixed cards or stock content.

Image button:

- group
- full width
- select-none
- overflow hidden
- 8px radius
- line border
- surface background
- image `h-auto w-full`
- lazy load
- intrinsic width/height from EXIF where available
- on load call one batched `requestAnimationFrame` ScrollTrigger refresh
- hover image scale `1.015`, `500ms ease-out`
- disable the transition in reduced motion

Photo metadata:

- only render if specs or date exist
- figcaption `mt-3`
- flex wrap
- horizontal gap 12
- Bricolage 12px muted
- specs and date separated by a natural 12px gap

The empty state is a max-width `6xl`, `px-6`, `py-16 md:py-24`, then `No photos yet.` in 14px muted text.

### Rail view

Rail viewport:

- full width
- `mt-12`
- select-none
- overflow hidden

Track:

- flex
- width max
- touch-none
- no text selection
- align start
- horizontal gap `16px`
- horizontal padding `px-6 md:px-12`

Each rail figure is shrink-0. Rail image:

- `h-[48vh]`
- max height `480px`
- width auto
- no distortion
- `draggable=false`
- group hover scale `1.015`, `500ms ease-out`

Draggable setup:

- only in rail view
- type `x`
- inertia true
- bounds:

```ts
minX = Math.min(0, viewport.clientWidth - track.offsetWidth)
maxX = 0
minY = 0
maxY = 0
```

- on press, kill track tweens
- sync x between `minX` and `0`
- call `draggable.applyBounds(bounds())`
- reapply on window resize
- remove load and resize listeners on cleanup
- kill Draggable on view change/unmount

### Flip open and close

For opening:

- capture `Flip.getState(element)` only outside reduced motion
- set open index

For closing:

- outside reduced motion capture the overlay image state and matching photo id
- inside reduced motion set no pending close state
- set open index to null

When open:

- run `Flip.from(state, { targets: overlayImgRef.current, duration: 0.45, ease: 'power3.out' })`
- clear pending state

When closing:

- find target image by `img[data-flip-id]` and matching photo id
- run `Flip.from(closeState, { targets: target, duration: 0.45, ease: 'power3.out' })`

This must be a real Flip state-to-fit expansion and contraction, not a crossfade or scale-only overlay.

Overlay:

- fixed inset 0
- z-index 50
- flex column
- `bg-black/90`
- backdrop-blur-md
- role dialog
- aria modal
- aria label `Photo`
- stop Lenis
- restore Lenis/overflow on close

Image area:

- flex 1
- min height 0
- centered
- 24px padding
- image max height and max width, `object-contain`

Controls:

- max width 6xl
- centered
- flex wrap
- justify between
- gap 16px
- horizontal padding 24px
- bottom padding 24px
- metadata text joins `camera`, `specs`, and `date` with ` · `
- Prev / Next / Close min height 44px
- 8px radius
- line border
- surface background
- ink text
- accent text on hover
- close button autofocus

Click outside overlay:

- close only if clicking outside the image and controls
- no close while clicking Prev/Next/controls

Keyboard:

- Escape closes
- ArrowRight next photo
- ArrowLeft previous photo
- wrap indices modulo photo count

Reduced motion:

- skip Flip captures and transitions
- immediate open/close

## 13. FooterLinks

Create `FooterLinks` with a top 1px line border and base background.

Desktop:

- max width `6xl`
- `px-6 py-12 md:px-12 md:py-16`

Mobile:

- an explicit two-column grid
- horizontal gap 24px
- vertical gap 12px

Medium and above:

- flex row wrap
- gap 32px

Each list item has:

- mobile bottom line border and bottom padding 8px
- medium and above no item border/padding

Link typography:

- Doto
- 24px
- ink for links
- muted for unavailable Spotify
- underline transparent initially
- underline offset 4px

The footer uses SplitText with `document.fonts.ready`:

- split each `[data-split]` into chars
- capture each link's resting color
- on pointer enter:
  - cancel conflicting sweep
  - chars go accent
  - y `-3`
  - duration `0.24`
  - stagger `0.02`
  - ease `power2.out`
  - link underline becomes accent
- pointer leave:
  - rest color
  - y `0`
  - duration `0.24`
  - stagger `0.02`
  - ease `power2.out`
  - underline transparent

### Footer IntersectionObserver character wave

The actual current implementation uses a GSAP timeline and `power2.out` character stagger, not a true sine.inOut wave.

For the exact source snapshot, implement:

- IntersectionObserver with threshold `0.25`
- wait `120ms` after the footer enters
- play one sweep
- overlap links in the timeline with offsets
- for each link i:
  - i 0 offset `0`
  - i > 0 offset `-=0.22`
- animate chars accent/y `-5` over `0.24`, stagger `0.02`, `power2.out`
- underline accent
- then chars rest/y `0` over `0.26`, stagger `0.02`, `power2.out`
- underline transparent

For the explicitly requested rebuilt target variant described as a `sine.inOut` character wave, use a restrained sine-in-out character lift instead: each character is staggered and temporarily lifted, while the underline is accent for the same sweep. This must be quiet and functional, not a decorative idle loop. The source snapshot priority is the exact `power2.out` implementation unless the rebuild prompt explicitly requires the named sine variant.

No footer motion runs at reduced motion.

### Discord clipboard status

Discord button:

- no link
- `copyText: numaiambere`
- use `navigator.clipboard.writeText`
- success status `Copied`
- failure status `Copy unavailable`
- status in Doto 14px
- success/inactive status muted
- copy unavailable status accent
- status is aria-live polite and aria-atomic
- status entry: from opacity 0, y `3`, ink to opacity 1, y `-3`, accent, duration `0.24`, `power2.out`
- after `1250ms`, animate opacity 0, y `-6`, duration `0.25`, `power2.in`
- clear status in `onComplete`
- clear timeout on unmount
- status is pointer-events none and positioned relative to its button

## 14. React 19 and cleanup gotchas

- wrap all GSAP animation setup in `useGSAP(() => { ... }, { scope: rootRef })`
- for setup that depends on state, add `dependencies: [...]`
- use `contextSafe()` for callbacks that can execute outside the original context
- StrictMode mount/unmount remounts must clean fully
- cleanup must:
  - kill or revert timelines
  - remove canvas listeners
  - disconnect ResizeObserver and IntersectionObserver
  - cancel animation frames
  - revert SplitText
  - kill Draggable
  - destroy Lenis
- never register GSAP plugins during render
- register all plugins once in `src/lib/gsap.ts`
- never leave old QuickTo instances or event listeners alive
- wait for `document.fonts.ready` before SplitText
- for reduced motion, render static states and remove animation loops
- use native matchMedia in every motion feature

## 15. Tailwind v4 gotchas

- do not create `tailwind.config.js`
- define fonts and colors in `src/index.css` using `@theme`
- utility classes such as `bg-surface/65` and `border-ink/15` use arbitrary alpha syntax and must remain compatible with Tailwind v4
- do not add a parallel CSS class system or conflicting utility names
- avoid CSS `columns-*` for the explicit flex-masonry rebuild target
- if recreating the current snapshot literally, the source is one exception: its PixelGallery grid branch currently uses Tailwind `columns-1 md:columns-2`
- preserve `overflow-hidden` on outer telemetry and surface containers to eliminate clipping and corner issues
- after class or CSS changes, run the Tailwind build rather than assuming utility generation

## 16. Windows PowerShell 5.1 and validation commands

Run each command separately. Do not chain with `&&`.

Install:

```powershell
npm install
```

Typecheck:

```powershell
npm run typecheck
```

Production build:

```powershell
npm run build
```

Lint:

```powershell
npm run lint
```

Dev:

```powershell
npm run dev
```

No PowerShell command should include `&&`.

## 17. Verification checklist

- [ ] React 19 StrictMode app mounts once logically and remains stable through dev remounts
- [ ] Lenis and GSAP ticker are synchronized
- [ ] Lenis stops/restores correctly around photo overlays
- [ ] Tailwind v4 utilities build with no `tailwind.config.js`
- [ ] Doto Variable and Bricolage Grotesque Variable are the only fonts
- [ ] all exact color tokens render: base, surface, line, ink, muted, accent
- [ ] one 8px radius is used for cards, controls, and surfaces
- [ ] no card drop shadows, radial glows, multi-color gradients, blobs, emoji, terminal badges, or invented copy
- [ ] optical glass is limited to the hero and restrained scene/lightbox contexts
- [ ] hero uses no more than two CTAs
- [ ] hero title names are exactly `vix2powered` and `slowframes`
- [ ] hero title toggle and character repulsion work after fonts load
- [ ] hero dot plane fully covers the viewport at 100% zoom at all cursor corners
- [ ] dot-plane overscan is at least `3.2` times width/height and maximum tilt is subtle
- [ ] click ripples use the exact speed/radius/height math and remove after four-ripple rollover
- [ ] reduced motion removes hero entrance, canvas loop, title movement, and weather tilt
- [ ] telemetry fetch uses exact Constanța coordinates and Open-Meteo URL
- [ ] offline weather fallback leaves no fabricated temperature or condition
- [ ] temperature reels show negative sign, whole digits, decimal, fraction digits, and °C with no empty trailing boxes
- [ ] Feels-like text appears only in the temperature card
- [ ] Wind text appears only in the local-time card
- [ ] telemetry container has consistent 8px radius and no flat top-left corner
- [ ] night mode in Sunrise/Sunset has no red far-left tick
- [ ] daylight marker moves from 0 to 100% smoothly only during daylight
- [ ] moon uses a realistic monochrome spherical terminator disc and readable ink-colored illumination
- [ ] local clock uses Europe/Bucharest
- [ ] moon and daylight calculations remain current while offline
- [ ] pinned scenes transition at the exact hold/exit/enter timing and snap positions
- [ ] coding, gaming, music, and photography surfaces behave as specified
- [ ] photography surface returns to neutral on leave
- [ ] gallery loads real public photos and real EXIF metadata
- [ ] gallery works at zero photos
- [ ] grid view is either two-column flex masonry or the literal CSS-column source snapshot
- [ ] rail is draggable with inertia and bounded x movement
- [ ] lightbox uses GSAP Flip open and close, not a fake scale-only modal
- [ ] overlay pauses/restarts Lenis and supports keyboard Escape/Arrow navigation
- [ ] footer contains exactly Instagram, TikTok, Discord, and Spotify
- [ ] Discord copy success/failure status works and clears after timeout
- [ ] footer split-text sweep runs once on view and is canceled for reduced motion
- [ ] `npm run typecheck` passes
- [ ] `npm run build` passes
