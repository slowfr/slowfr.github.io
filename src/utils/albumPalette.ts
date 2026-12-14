export interface RgbColor {
  r: number
  g: number
  b: number
}

export interface AlbumColorPalette {
  average: RgbColor
  primary: RgbColor
  secondary: RgbColor
  highlight: RgbColor
}

export interface AlbumCardTheme {
  averageRgb: string
  gradientBackground: string
  borderColor: string
  accentColor: string
  glowColor: string
}

export interface PodiumSplit<T> {
  first: T | null
  second: T | null
  third: T | null
  rest: T[]
}

const FALLBACK_PALETTES: readonly AlbumColorPalette[] = [
  {
    average: { r: 118, g: 28, b: 34 },
    primary: { r: 178, g: 36, b: 44 },
    secondary: { r: 72, g: 24, b: 38 },
    highlight: { r: 235, g: 98, b: 102 },
  },
  {
    average: { r: 42, g: 68, b: 108 },
    primary: { r: 58, g: 94, b: 146 },
    secondary: { r: 24, g: 42, b: 74 },
    highlight: { r: 142, g: 182, b: 232 },
  },
  {
    average: { r: 116, g: 76, b: 34 },
    primary: { r: 164, g: 108, b: 48 },
    secondary: { r: 66, g: 42, b: 20 },
    highlight: { r: 228, g: 172, b: 104 },
  },
  {
    average: { r: 38, g: 88, b: 74 },
    primary: { r: 54, g: 122, b: 102 },
    secondary: { r: 20, g: 52, b: 46 },
    highlight: { r: 128, g: 204, b: 182 },
  },
  {
    average: { r: 92, g: 50, b: 70 },
    primary: { r: 128, g: 72, b: 96 },
    secondary: { r: 52, g: 28, b: 42 },
    highlight: { r: 208, g: 142, b: 172 },
  },
  {
    average: { r: 68, g: 78, b: 92 },
    primary: { r: 96, g: 108, b: 124 },
    secondary: { r: 38, g: 44, b: 54 },
    highlight: { r: 182, g: 196, b: 216 },
  },
]

function clampChannel(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(255, Math.round(value)))
}

function normalizeColor(color: RgbColor): RgbColor {
  return {
    r: clampChannel(color.r),
    g: clampChannel(color.g),
    b: clampChannel(color.b),
  }
}

export function getFallbackAlbumPalette(index: number): AlbumColorPalette {
  const safeIndex = Math.abs(Math.floor(index)) % FALLBACK_PALETTES.length
  return FALLBACK_PALETTES[safeIndex] ?? FALLBACK_PALETTES[0]
}

function boostToReadableTone(color: RgbColor, minFloor: number, maxCap: number): RgbColor {
  const maxChannel = Math.max(color.r, color.g, color.b, 1)
  const minChannel = Math.min(color.r, color.g, color.b)
  const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b

  let scale = 1
  if (lum < minFloor) {
    scale = minFloor / Math.max(18, lum)
  } else if (lum > maxCap) {
    scale = maxCap / lum
  }

  const r = clampChannel(color.r * scale)
  const g = clampChannel(color.g * scale)
  const b = clampChannel(color.b * scale)

  if (maxChannel === minChannel) {
    return {
      r: clampChannel(Math.max(minFloor, Math.min(maxCap, r))),
      g: clampChannel(Math.max(minFloor, Math.min(maxCap, g))),
      b: clampChannel(Math.max(minFloor, Math.min(maxCap, b))),
    }
  }
  return { r, g, b }
}

/**
 * Extracts the arithmetic average RGB color from an RGBA pixel buffer (from
 * offscreen canvas image sampling) and computes contrast-safe top/accent tones.
 */
export function extractAverageColorFromRgbaPixels(
  pixels: ArrayLike<number>,
  fallbackIndex = 0,
): RgbColor {
  const fallback = getFallbackAlbumPalette(fallbackIndex).average
  if (!pixels || pixels.length < 4) return fallback

  const totalPixels = Math.floor(pixels.length / 4)
  const stride = Math.max(1, Math.floor(totalPixels / 576))

  let rSum = 0
  let gSum = 0
  let bSum = 0
  let count = 0

  for (let p = 0; p < totalPixels; p += stride) {
    const offset = p * 4
    const r = pixels[offset] ?? 0
    const g = pixels[offset + 1] ?? 0
    const b = pixels[offset + 2] ?? 0
    const a = pixels[offset + 3] ?? 255
    if (a < 120) continue

    rSum += r
    gSum += g
    bSum += b
    count += 1
  }

  if (count === 0) return fallback

  return {
    r: Math.round(rSum / count),
    g: Math.round(gSum / count),
    b: Math.round(bSum / count),
  }
}

export function extractPaletteFromRgbaPixels(
  pixels: ArrayLike<number>,
  fallbackIndex = 0,
): AlbumColorPalette {
  const fallback = getFallbackAlbumPalette(fallbackIndex)
  if (!pixels || pixels.length < 4) return fallback

  const rawAverage = extractAverageColorFromRgbaPixels(pixels, fallbackIndex)
  const balancedAverage = boostToReadableTone(rawAverage, 42, 128)
  const primary = boostToReadableTone(rawAverage, 58, 172)
  const secondary = boostToReadableTone(
    {
      r: Math.round(balancedAverage.r * 0.45),
      g: Math.round(balancedAverage.g * 0.45),
      b: Math.round(balancedAverage.b * 0.45),
    },
    18,
    78,
  )
  const highlight = boostToReadableTone(
    {
      r: Math.min(255, Math.round(primary.r * 1.32 + 44)),
      g: Math.min(255, Math.round(primary.g * 1.32 + 44)),
      b: Math.min(255, Math.round(primary.b * 1.32 + 44)),
    },
    158,
    232,
  )

  return {
    average: normalizeColor(balancedAverage),
    primary: normalizeColor(primary),
    secondary: normalizeColor(secondary),
    highlight: normalizeColor(highlight),
  }
}

/**
 * Builds a vertical gradient starting from the album cover's average color
 * at the top and fading smoothly down into pure black (#000000) at the bottom.
 */
export function buildSongCardTheme(palette: AlbumColorPalette): AlbumCardTheme {
  const avg = normalizeColor(palette.average)
  const h = normalizeColor(palette.highlight)

  const midR = clampChannel(avg.r * 0.42)
  const midG = clampChannel(avg.g * 0.42)
  const midB = clampChannel(avg.b * 0.42)

  const gradientBackground = `linear-gradient(180deg, rgb(${avg.r}, ${avg.g}, ${avg.b}) 0%, rgba(${midR}, ${midG}, ${midB}, 0.94) 52%, #000000 90%, #000000 100%)`

  return {
    averageRgb: `rgb(${avg.r}, ${avg.g}, ${avg.b})`,
    gradientBackground,
    borderColor: `rgba(${h.r}, ${h.g}, ${h.b}, 0.24)`,
    accentColor: `rgb(${h.r}, ${h.g}, ${h.b})`,
    glowColor: `rgba(${avg.r}, ${avg.g}, ${avg.b}, 0.28)`,
  }
}

function rgbHex(color: RgbColor): string {
  return `#${clampChannel(color.r).toString(16).padStart(2, '0')}${clampChannel(color.g).toString(16).padStart(2, '0')}${clampChannel(color.b).toString(16).padStart(2, '0')}`
}

export function buildPlaceholderCoverDataUri(
  index: number,
  palette = getFallbackAlbumPalette(index),
): string {
  const safeIdx = Math.abs(Math.floor(index))
  const pHex = rgbHex(palette.primary)
  const sHex = rgbHex(palette.secondary)
  const hHex = rgbHex(palette.highlight)
  const variant = safeIdx % 6

  const cx = 140 + ((safeIdx * 37) % 120)
  const cy = 136 + ((safeIdx * 53) % 120)
  const ringR = 112 + (variant % 3) * 22
  const tilt = -24 + variant * 11

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">`,
    `<defs>`,
    `<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `<stop offset="0%" stop-color="${sHex}"/>`,
    `<stop offset="56%" stop-color="${pHex}"/>`,
    `<stop offset="100%" stop-color="${sHex}"/>`,
    `</linearGradient>`,
    `<radialGradient id="glow" cx="${Math.round((cx / 400) * 100)}%" cy="${Math.round((cy / 400) * 100)}%" r="65%">`,
    `<stop offset="0%" stop-color="${hHex}" stop-opacity="0.82"/>`,
    `<stop offset="52%" stop-color="${pHex}" stop-opacity="0.38"/>`,
    `<stop offset="100%" stop-color="${sHex}" stop-opacity="0"/>`,
    `</radialGradient>`,
    `</defs>`,
    `<rect width="400" height="400" fill="url(#bg)"/>`,
    `<rect width="400" height="400" fill="url(#glow)"/>`,
    `<g transform="rotate(${tilt} 200 200)" opacity="0.72">`,
    `<circle cx="${cx}" cy="${cy}" r="${ringR}" fill="none" stroke="${hHex}" stroke-width="2" stroke-opacity="0.65"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${Math.round(ringR * 0.62)}" fill="${sHex}" fill-opacity="0.42" stroke="#f4f4f0" stroke-width="1" stroke-opacity="0.24"/>`,
    `<line x1="36" y1="${110 + variant * 28}" x2="364" y2="${110 + variant * 28}" stroke="#f4f4f0" stroke-width="1" stroke-opacity="0.22"/>`,
    `<line x1="${108 + variant * 26}" y1="36" x2="${108 + variant * 26}" y2="364" stroke="${hHex}" stroke-width="1" stroke-opacity="0.28"/>`,
    `</g>`,
    `<rect x="20" y="20" width="360" height="360" fill="none" stroke="#f4f4f0" stroke-opacity="0.12" stroke-width="1"/>`,
    `</svg>`,
  ].join('')

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function splitPodiumAndRestSongs<T>(songs: readonly T[]): PodiumSplit<T> {
  return {
    first: songs[0] ?? null,
    second: songs[1] ?? null,
    third: songs[2] ?? null,
    rest: songs.slice(3),
  }
}

export function computeHorizontalSliderRatio(
  clientX: number,
  trackLeft: number,
  trackWidth: number,
): number {
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(trackLeft) ||
    !Number.isFinite(trackWidth) ||
    trackWidth <= 0
  ) {
    return 0
  }
  const ratio = (clientX - trackLeft) / trackWidth
  return Math.max(0, Math.min(1, Math.round(ratio * 1000) / 1000))
}

export function computeScrubTargetTimeSec(
  ratio: number,
  durationSec: number,
): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0
  if (!Number.isFinite(ratio)) return 0
  const clamped = Math.max(0, Math.min(1, ratio))
  return Math.round(clamped * durationSec * 100) / 100
}
