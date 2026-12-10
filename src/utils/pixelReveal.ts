export interface GlyphPixelParticle {
  tx: number
  ty: number
  sx: number
  sy: number
  startAlpha: number
  delay: number
  size: number
}

export interface EvaluatedParticleState {
  x: number
  y: number
  alpha: number
}

export const PIXEL_REVEAL_CONFIG = {
  DURATION_MS: 1050,
  CANVAS_BLEED_PX: 28,
  MAX_SCATTER_X: 18,
  MAX_SCATTER_Y: 11,
  MIN_START_ALPHA: 0.08,
  MAX_START_ALPHA: 0.34,
  CROSSFADE_START: 0.62,
  CANVAS_FADEOUT_START: 0.78,
} as const

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

export function hashPixelSeed(x: number, y: number, index: number): number {
  let h = (x * 374761393 + y * 668265263 + index * 1442695041) | 0
  h = ((h ^ (h >>> 13)) * 1274126177) | 0
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967295
}

export function computeSampleStep(
  width: number,
  height: number,
  targetMaxSamples = 1800,
): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 3
  }
  const area = width * height
  const rawStep = Math.sqrt(area / Math.max(100, targetMaxSamples))
  return Math.max(2, Math.min(6, Math.round(rawStep)))
}

export function extractGlyphPixels(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  step: number,
  maxScatterX: number = PIXEL_REVEAL_CONFIG.MAX_SCATTER_X,
  maxScatterY: number = PIXEL_REVEAL_CONFIG.MAX_SCATTER_Y,
): GlyphPixelParticle[] {
  const safeW = Math.max(0, Math.floor(width))
  const safeH = Math.max(0, Math.floor(height))
  const safeStep = Math.max(1, Math.floor(step))
  if (safeW === 0 || safeH === 0 || rgba.length < safeW * safeH * 4) {
    return []
  }

  const particles: GlyphPixelParticle[] = []
  const dotSize = Math.max(1.5, Math.min(3.5, safeStep * 0.92))
  let index = 0

  for (let y = 0; y < safeH; y += safeStep) {
    for (let x = 0; x < safeW; x += safeStep) {
      const alpha = rgba[(y * safeW + x) * 4 + 3] ?? 0
      if (alpha < 80) continue

      const h1 = hashPixelSeed(x, y, index)
      const h2 = hashPixelSeed(y, x, index + 17)
      const h3 = hashPixelSeed(x + y, x ^ y, index + 53)
      const h4 = hashPixelSeed(x * 3, y * 5, index + 97)

      const xRatio = x / Math.max(1, safeW)
      const angle = h1 * Math.PI * 2
      const radiusFactor = 0.25 + h2 * 0.75

      particles.push({
        tx: x,
        ty: y,
        sx: Math.cos(angle) * maxScatterX * radiusFactor,
        sy: Math.sin(angle) * maxScatterY * radiusFactor,
        startAlpha:
          PIXEL_REVEAL_CONFIG.MIN_START_ALPHA +
          h3 * (PIXEL_REVEAL_CONFIG.MAX_START_ALPHA - PIXEL_REVEAL_CONFIG.MIN_START_ALPHA),
        delay: Math.min(0.28, xRatio * 0.2 + h4 * 0.08),
        size: dotSize,
      })
      index += 1
    }
  }

  return particles
}

export function evaluateParticleAtProgress(
  particle: GlyphPixelParticle,
  progress: number,
): EvaluatedParticleState {
  const p = clamp01(progress)
  const localT = clamp01((p - particle.delay) / Math.max(0.01, 1 - particle.delay))
  const eased = 1 - Math.pow(1 - localT, 3.2)

  return {
    x: particle.tx + particle.sx * (1 - eased),
    y: particle.ty + particle.sy * (1 - eased),
    alpha:
      particle.startAlpha +
      (1 - particle.startAlpha) * Math.pow(eased, 1.25),
  }
}

export function computeWordmarkRevealBlend(progress: number): {
  domOpacity: number
  canvasOpacity: number
} {
  const p = clamp01(progress)

  const domRange = 1 - PIXEL_REVEAL_CONFIG.CROSSFADE_START
  const domRaw = clamp01((p - PIXEL_REVEAL_CONFIG.CROSSFADE_START) / Math.max(0.01, domRange))
  const domOpacity = domRaw * domRaw * (3 - 2 * domRaw)

  const canvasRange = 1 - PIXEL_REVEAL_CONFIG.CANVAS_FADEOUT_START
  const canvasOut = clamp01(
    (p - PIXEL_REVEAL_CONFIG.CANVAS_FADEOUT_START) / Math.max(0.01, canvasRange),
  )
  const canvasOpacity = 1 - canvasOut * canvasOut

  return { domOpacity, canvasOpacity }
}
