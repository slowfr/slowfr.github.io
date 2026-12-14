import {
  ASCII_EYE_RAMP,
  createAsciiEyeShaderEngine,
  EYE_SHADE_LEVELS,
} from './asciiEyeShader'

export type TelemetryClusterId =
  | 'clock'
  | 'weather-temp'
  | 'weather-moon'
  | 'weather-solar'
  | 'discord'
  | 'spotify'

export interface TelemetryClusterBox {
  id: TelemetryClusterId | 'hero-copy'
  left: number
  top: number
  right: number
  bottom: number
}

export interface TelemetryParticlePalette {
  ink: string
  muted: string
  accent: string
}

export interface HeroCopyTarget {
  x: number
  y: number
  w: number
  h: number
  charCode: number
  kind: 0 | 1 | 2
  isDisplay: boolean
}

export interface HeroCopySamplingResult {
  targets: HeroCopyTarget[]
  box: TelemetryClusterBox | null
  tagsFontSizePx: number
  bodyFontSizePx: number
  tagsFontFamily?: string
  bodyFontFamily?: string
}

export interface AsciiEyeSeed {
  x: number
  y: number
  charCode: number
  shade: number
}

export interface AsciiEyeSplitPayload {
  originX: number
  originY: number
  seeds: AsciiEyeSeed[]
}

/**
 * Monochrome black-through-white tones matching AsciiEyeCanvas shades
 * so dots & dust specks contrast naturally over the dark crimson-tinted canvas
 * without colored streak bars.
 */
export const MONOCHROME_PARTICLE_SHADES: readonly string[] = [
  'rgb(15, 15, 18)',
  'rgb(32, 32, 36)',
  'rgb(68, 68, 74)',
  'rgb(118, 118, 122)',
  'rgb(168, 168, 170)',
  'rgb(208, 208, 208)',
  'rgb(232, 232, 229)',
  'rgb(244, 244, 240)',
] as const

export const TELEMETRY_FIELD_CONFIG = {
  POOL_CAPACITY: 760,
  DESKTOP_COUNT: 680,
  TABLET_COUNT: 380,
  COARSE_TABLET_COUNT: 280,
  MOBILE_COUNT: 200,
  DESKTOP_BREAKPOINT_PX: 1024,
  MOBILE_BREAKPOINT_PX: 640,
  PERIMETER_OFFSET_MIN_PX: 6,
  PERIMETER_OFFSET_MAX_PX: 13.5,
  MOBILE_OFFSET_MIN_PX: 4.5,
  MOBILE_OFFSET_MAX_PX: 9.5,
  SPECK_RADIUS_MIN_PX: 0.5,
  SPECK_RADIUS_MAX_PX: 2.0,
  HOLD_MIN_SEC: 5.2,
  HOLD_MAX_SEC: 8.0,
  COPY_SHARE: 0.38,
  MOBILE_COPY_SHARE: 0.48,
  COPY_GLYPH_MORPH_U: 0.26,
  COPY_FLIGHT_MIN_SEC: 0.84,
  COPY_FLIGHT_MAX_SEC: 0.87,
  COPY_MOBILE_FLIGHT_MIN_SEC: 0.72,
  COPY_MOBILE_FLIGHT_MAX_SEC: 0.74,
  COPY_HOLD_MIN_SEC: 0.52,
  COPY_HOLD_MAX_SEC: 0.58,
  COPY_MOBILE_HOLD_MIN_SEC: 0.16,
  COPY_MOBILE_HOLD_MAX_SEC: 0.2,
  COPY_FADE_MIN_SEC: 0.44,
  COPY_FADE_MAX_SEC: 0.5,
  COPY_MOBILE_FADE_MIN_SEC: 0.34,
  COPY_MOBILE_FADE_MAX_SEC: 0.4,
  LOCK_FALLBACK_SEC: 2.25,
  VIEWPORT_PAD_PX: 4,
} as const

export const DEFAULT_TELEMETRY_PALETTE: TelemetryParticlePalette = {
  ink: '#f4f4f0',
  muted: '#a1a1aa',
  accent: '#d71921',
}

export interface TelemetryParticlePool {
  capacity: number
  activeCount: number
  lockedCount: number
  formedCount: number
  active: Uint8Array
  locked: Uint8Array
  role: Uint8Array
  kind: Uint8Array
  shadeIdx: Uint8Array
  copyIsDisplay: Uint8Array
  glyphCode: Uint16Array
  targetCharCode: Uint16Array
  clusterIdx: Int16Array
  perimU: Float32Array
  perimSpeed: Float32Array
  perimOffset: Float32Array
  x: Float32Array
  y: Float32Array
  prevX: Float32Array
  prevY: Float32Array
  startX: Float32Array
  startY: Float32Array
  targetX: Float32Array
  targetY: Float32Array
  curveOffset: Float32Array
  vx: Float32Array
  vy: Float32Array
  tanX: Float32Array
  tanY: Float32Array
  age: Float32Array
  delay: Float32Array
  splitDur: Float32Array
  flightDur: Float32Array
  flightElapsed: Float32Array
  holdDur: Float32Array
  fadeDur: Float32Array
  shimmerPhase: Float32Array
  shimmerFreq: Float32Array
  radius: Float32Array
  maxAlpha: Float32Array
  alpha: Float32Array
  glyphAlpha: Float32Array
  glyphScale: Float32Array
  glyphAngle: Float32Array
  initialAngle: Float32Array
}

// Reusable scratch buffers so stepTelemetryParticlePool stays allocation-free per frame
const _perimScratch = { tx: 0, ty: 0, utx: 0, uty: 0 }
const _repelScratch = { x: 0, y: 0, vx: 0, vy: 0 }

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t)
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) * 0.5
}

function easeOutCubic(t: number): number {
  const u = clamp01(t)
  return 1 - Math.pow(1 - u, 3)
}

export function getEyeSplitParticleCount(
  viewportWidth: number,
  isCoarsePointer = false,
): number {
  if (viewportWidth < TELEMETRY_FIELD_CONFIG.MOBILE_BREAKPOINT_PX) {
    return TELEMETRY_FIELD_CONFIG.MOBILE_COUNT
  }
  if (isCoarsePointer) {
    return TELEMETRY_FIELD_CONFIG.COARSE_TABLET_COUNT
  }
  if (viewportWidth < TELEMETRY_FIELD_CONFIG.DESKTOP_BREAKPOINT_PX) {
    return TELEMETRY_FIELD_CONFIG.TABLET_COUNT
  }
  return TELEMETRY_FIELD_CONFIG.DESKTOP_COUNT
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function createTelemetryParticlePool(
  capacity: number = TELEMETRY_FIELD_CONFIG.POOL_CAPACITY,
): TelemetryParticlePool {
  return {
    capacity,
    activeCount: 0,
    lockedCount: 0,
    formedCount: 0,
    active: new Uint8Array(capacity),
    locked: new Uint8Array(capacity),
    role: new Uint8Array(capacity),
    kind: new Uint8Array(capacity),
    shadeIdx: new Uint8Array(capacity),
    copyIsDisplay: new Uint8Array(capacity),
    glyphCode: new Uint16Array(capacity),
    targetCharCode: new Uint16Array(capacity),
    clusterIdx: new Int16Array(capacity),
    perimU: new Float32Array(capacity),
    perimSpeed: new Float32Array(capacity),
    perimOffset: new Float32Array(capacity),
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    prevX: new Float32Array(capacity),
    prevY: new Float32Array(capacity),
    startX: new Float32Array(capacity),
    startY: new Float32Array(capacity),
    targetX: new Float32Array(capacity),
    targetY: new Float32Array(capacity),
    curveOffset: new Float32Array(capacity),
    vx: new Float32Array(capacity),
    vy: new Float32Array(capacity),
    tanX: new Float32Array(capacity),
    tanY: new Float32Array(capacity),
    age: new Float32Array(capacity),
    delay: new Float32Array(capacity),
    splitDur: new Float32Array(capacity),
    flightDur: new Float32Array(capacity),
    flightElapsed: new Float32Array(capacity),
    holdDur: new Float32Array(capacity),
    fadeDur: new Float32Array(capacity),
    shimmerPhase: new Float32Array(capacity),
    shimmerFreq: new Float32Array(capacity),
    radius: new Float32Array(capacity),
    maxAlpha: new Float32Array(capacity),
    alpha: new Float32Array(capacity),
    glyphAlpha: new Float32Array(capacity),
    glyphScale: new Float32Array(capacity),
    glyphAngle: new Float32Array(capacity),
    initialAngle: new Float32Array(capacity),
  }
}

export function clearTelemetryParticlePool(pool: TelemetryParticlePool): void {
  pool.active.fill(0)
  pool.locked.fill(0)
  pool.role.fill(0)
  pool.shadeIdx.fill(0)
  pool.alpha.fill(0)
  pool.glyphAlpha.fill(0)
  pool.glyphScale.fill(1)
  pool.glyphAngle.fill(0)
  pool.activeCount = 0
  pool.lockedCount = 0
  pool.formedCount = 0
}

export function computeBoxSignedDistance(
  x: number,
  y: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): { sdf: number; nx: number; ny: number } {
  const cx = (left + right) * 0.5
  const cy = (top + bottom) * 0.5
  const hw = Math.max(0.5, (right - left) * 0.5)
  const hh = Math.max(0.5, (bottom - top) * 0.5)

  const dx = x - cx
  const dy = y - cy
  const qx = Math.abs(dx) - hw
  const qy = Math.abs(dy) - hh

  if (qx > 0 || qy > 0) {
    const ox = qx > 0 ? qx : 0
    const oy = qy > 0 ? qy : 0
    const dist = Math.hypot(ox, oy)
    if (dist > 1e-6) {
      return {
        sdf: dist,
        nx: qx > 0 ? Math.sign(dx) * (ox / dist) : 0,
        ny: qy > 0 ? Math.sign(dy) * (oy / dist) : 0,
      }
    }
  }

  if (qx > qy) {
    return {
      sdf: qx,
      nx: dx >= 0 ? 1 : -1,
      ny: 0,
    }
  }
  return {
    sdf: qy,
    nx: 0,
    ny: dy >= 0 ? 1 : -1,
  }
}

/**
 * C1-continuous rounded-rectangle perimeter sampler writing directly into `_perimScratch`.
 */
function sampleRoundedPerimeterInto(
  expL: number,
  expT: number,
  expR: number,
  expB: number,
  u: number,
  dirSign: number,
): void {
  const expW = Math.max(2, expR - expL)
  const expH = Math.max(2, expB - expT)
  const r = Math.min(7, expW * 0.14, expH * 0.14)
  const sw = Math.max(0.5, expW - 2 * r)
  const sh = Math.max(0.5, expH - 2 * r)
  const arc = 0.5 * Math.PI * r
  const totalP = 2 * sw + 2 * sh + 4 * arc

  const wrappedU = ((u % 1) + 1) % 1
  const s = wrappedU * totalP

  const b1 = sw
  const b2 = b1 + arc
  const b3 = b2 + sh
  const b4 = b3 + arc
  const b5 = b4 + sw
  const b6 = b5 + arc
  const b7 = b6 + sh

  let tx: number
  let ty: number
  let utx: number
  let uty: number

  if (s < b1) {
    tx = expL + r + s
    ty = expT
    utx = 1
    uty = 0
  } else if (s < b2) {
    const theta = -Math.PI * 0.5 + (s - b1) / r
    tx = expR - r + Math.cos(theta) * r
    ty = expT + r + Math.sin(theta) * r
    utx = -Math.sin(theta)
    uty = Math.cos(theta)
  } else if (s < b3) {
    tx = expR
    ty = expT + r + (s - b2)
    utx = 0
    uty = 1
  } else if (s < b4) {
    const theta = (s - b3) / r
    tx = expR - r + Math.cos(theta) * r
    ty = expB - r + Math.sin(theta) * r
    utx = -Math.sin(theta)
    uty = Math.cos(theta)
  } else if (s < b5) {
    tx = expR - r - (s - b4)
    ty = expB
    utx = -1
    uty = 0
  } else if (s < b6) {
    const theta = Math.PI * 0.5 + (s - b5) / r
    tx = expL + r + Math.cos(theta) * r
    ty = expB - r + Math.sin(theta) * r
    utx = -Math.sin(theta)
    uty = Math.cos(theta)
  } else if (s < b7) {
    tx = expL
    ty = expB - r - (s - b6)
    utx = 0
    uty = -1
  } else {
    const theta = Math.PI + (s - b7) / r
    tx = expL + r + Math.cos(theta) * r
    ty = expT + r + Math.sin(theta) * r
    utx = -Math.sin(theta)
    uty = Math.cos(theta)
  }

  _perimScratch.tx = tx
  _perimScratch.ty = ty
  _perimScratch.utx = utx * dirSign
  _perimScratch.uty = uty * dirSign
}

export function isReadableForegroundCssColor(colorStr: string): boolean {
  const raw = colorStr.trim().toLowerCase()
  if (!raw || raw === 'transparent') return false

  let r = 0
  let g = 0
  let b = 0
  let a = 1

  if (raw.startsWith('#')) {
    const hex = raw.slice(1)
    if (hex.length === 3) {
      r = Number.parseInt(hex[0] + hex[0], 16)
      g = Number.parseInt(hex[1] + hex[1], 16)
      b = Number.parseInt(hex[2] + hex[2], 16)
    } else if (hex.length === 6) {
      r = Number.parseInt(hex.slice(0, 2), 16)
      g = Number.parseInt(hex.slice(2, 4), 16)
      b = Number.parseInt(hex.slice(4, 6), 16)
    } else {
      return false
    }
  } else {
    const match = raw.match(
      /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)$/,
    )
    if (!match) return false
    r = Number.parseFloat(match[1])
    g = Number.parseFloat(match[2])
    b = Number.parseFloat(match[3])
    if (match[4] !== undefined) {
      a = match[4].endsWith('%')
        ? Number.parseFloat(match[4]) / 100
        : Number.parseFloat(match[4])
    }
  }

  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b) || a < 0.25) {
    return false
  }
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return luminance >= 0.045
}

export function readHeroParticlePalette(
  root: HTMLElement,
): TelemetryParticlePalette {
  const docStyles =
    typeof document !== 'undefined'
      ? window.getComputedStyle(document.documentElement)
      : null

  const pickColor = (
    selector: string,
    cssVarName: string,
    fallback: string,
  ): string => {
    const el = root.querySelector<HTMLElement>(selector)
    if (el) {
      const computed = window.getComputedStyle(el).color
      if (isReadableForegroundCssColor(computed)) {
        return computed
      }
    }
    const token = docStyles?.getPropertyValue(cssVarName).trim() ?? ''
    if (token && isReadableForegroundCssColor(token)) {
      return token
    }
    return fallback
  }

  return {
    ink: pickColor(
      '[data-hero-copy-tags]',
      '--color-ink',
      DEFAULT_TELEMETRY_PALETTE.ink,
    ),
    muted: pickColor(
      '[data-hero-copy-body]',
      '--color-muted',
      DEFAULT_TELEMETRY_PALETTE.muted,
    ),
    accent: pickColor(
      '[data-hero-copy-accent]',
      '--color-accent',
      DEFAULT_TELEMETRY_PALETTE.accent,
    ),
  }
}

export function measureTelemetryClustersInRoot(
  root: HTMLElement,
): TelemetryClusterBox[] {
  const rootRect = root.getBoundingClientRect()
  const nodes = root.querySelectorAll<HTMLElement>('[data-telemetry-cluster]')
  const boxes: TelemetryClusterBox[] = []
  nodes.forEach((node) => {
    const id = node.dataset.telemetryCluster as TelemetryClusterId | undefined
    if (!id) return
    const rect = node.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    boxes.push({
      id,
      left: rect.left - rootRect.left,
      top: rect.top - rootRect.top,
      right: rect.right - rootRect.left,
      bottom: rect.bottom - rootRect.top,
    })
  })
  return boxes
}

/**
 * Samples per-character target positions and font sizes from the hero left-side
 * description block so particles morph coherently into aligned letters.
 */
export function measureHeroCopyTargetsInRoot(
  root: HTMLElement,
  copyYCompensation = 0,
): HeroCopySamplingResult {
  const copyRoot = root.querySelector<HTMLElement>('[data-hero-copy]')
  if (!copyRoot || typeof document === 'undefined') {
    return {
      targets: [],
      box: null,
      tagsFontSizePx: 18,
      bodyFontSizePx: 16,
    }
  }

  const tagsEl = copyRoot.querySelector<HTMLElement>('[data-hero-copy-tags]')
  const bodyEl = copyRoot.querySelector<HTMLElement>('[data-hero-copy-body]')
  const tagsComputed = tagsEl ? window.getComputedStyle(tagsEl) : null
  const bodyComputed = bodyEl ? window.getComputedStyle(bodyEl) : null
  const tagsFontSizePx = tagsComputed
    ? Number.parseFloat(tagsComputed.fontSize) || 18
    : 18
  const bodyFontSizePx = bodyComputed
    ? Number.parseFloat(bodyComputed.fontSize) || 16
    : 16
  const tagsFontFamily = tagsComputed?.fontFamily || "'Doto Variable', monospace"
  const bodyFontFamily =
    bodyComputed?.fontFamily || "'Bricolage Grotesque Variable', system-ui, sans-serif"

  const rootRect = root.getBoundingClientRect()
  const copyRect = copyRoot.getBoundingClientRect()
  if (copyRect.width <= 0 || copyRect.height <= 0) {
    return {
      targets: [],
      box: null,
      tagsFontSizePx,
      bodyFontSizePx,
      tagsFontFamily,
      bodyFontFamily,
    }
  }

  const box: TelemetryClusterBox = {
    id: 'hero-copy',
    left: copyRect.left - rootRect.left,
    top: copyRect.top - rootRect.top - copyYCompensation,
    right: copyRect.right - rootRect.left,
    bottom: copyRect.bottom - rootRect.top - copyYCompensation,
  }

  const targets: HeroCopyTarget[] = []
  const range = document.createRange()
  const walker = document.createTreeWalker(copyRoot, NodeFilter.SHOW_TEXT)

  let currentNode = walker.nextNode()
  while (currentNode) {
    const text = currentNode.nodeValue ?? ''
    const parentEl = currentNode.parentElement
    let kind: 0 | 1 | 2 = 2
    let isDisplay = false
    if (parentEl) {
      if (parentEl.closest('[data-hero-copy-tags]')) {
        isDisplay = true
        kind = parentEl.closest('[data-hero-copy-accent]') ? 1 : 0
      } else if (parentEl.closest('[data-hero-copy-ink]')) {
        kind = 0
      }
    }

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i]
      if (ch.trim().length === 0) continue
      range.setStart(currentNode, i)
      range.setEnd(currentNode, i + 1)
      const rect = range.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) continue
      targets.push({
        x: rect.left - rootRect.left + rect.width * 0.5,
        y: rect.top - rootRect.top - copyYCompensation + rect.height * 0.51,
        w: rect.width,
        h: rect.height,
        charCode: ch.charCodeAt(0),
        kind,
        isDisplay,
      })
    }

    currentNode = walker.nextNode()
  }

  range.detach()
  return {
    targets,
    box,
    tagsFontSizePx,
    bodyFontSizePx,
    tagsFontFamily,
    bodyFontFamily,
  }
}

export function sampleAsciiEyeSeedsFromFrame(params: {
  cols: number
  rows: number
  cellWidth: number
  cellHeight: number
  glyphIndices: Uint8Array
  shades: Uint8Array
  rectLeft: number
  rectTop: number
  rectWidth: number
  rectHeight: number
  maxSeeds?: number
}): AsciiEyeSplitPayload {
  const {
    cols,
    rows,
    cellWidth,
    cellHeight,
    glyphIndices,
    shades,
    rectLeft,
    rectTop,
    rectWidth,
    rectHeight,
    maxSeeds = TELEMETRY_FIELD_CONFIG.POOL_CAPACITY,
  } = params

  const logicalW = cols * cellWidth
  const logicalH = rows * cellHeight
  const scale = Math.min(rectWidth / logicalW, rectHeight / logicalH)
  const drawnW = logicalW * scale
  const drawnH = logicalH * scale
  const offsetX = rectLeft + (rectWidth - drawnW) * 0.5
  const offsetY = rectTop + (rectHeight - drawnH) * 0.5

  const candidates: number[] = []
  const total = cols * rows
  for (let idx = 0; idx < total; idx += 1) {
    const gIdx = glyphIndices[idx]
    const shade = shades[idx]
    if (gIdx > 0 && shade >= 2) {
      candidates.push(idx)
    }
  }

  const seeds: AsciiEyeSeed[] = []
  const step = candidates.length > maxSeeds ? candidates.length / maxSeeds : 1
  const count = Math.min(maxSeeds, candidates.length)

  for (let k = 0; k < count; k += 1) {
    const idx = candidates[Math.min(candidates.length - 1, Math.floor(k * step))]
    const r = Math.floor(idx / cols)
    const c = idx - r * cols
    const ch = ASCII_EYE_RAMP[glyphIndices[idx]] ?? '.'
    seeds.push({
      x: offsetX + (c + 0.5) * cellWidth * scale,
      y: offsetY + (r + 0.5) * cellHeight * scale,
      charCode: ch.charCodeAt(0),
      shade: shades[idx] / Math.max(1, EYE_SHADE_LEVELS - 1),
    })
  }

  return {
    originX: offsetX + drawnW * 0.5,
    originY: offsetY + drawnH * 0.5,
    seeds,
  }
}

export function buildFallbackAsciiEyeSplit(
  viewportWidth: number,
  viewportHeight: number,
): AsciiEyeSplitPayload {
  const cols = 70
  const rows = 26
  const cellWidth = 10
  const cellHeight = 16.5
  const engine = createAsciiEyeShaderEngine({
    cols,
    rows,
    cellWidth,
    cellHeight,
  })
  const frame = engine.renderFrame(1.35, 0)
  const maxW = Math.min(viewportWidth * 0.92, 720)
  const maxH = viewportHeight * 0.46
  const ratio = (cols * cellWidth) / (rows * cellHeight)
  const rectWidth = Math.min(maxW, maxH * ratio)
  const rectHeight = rectWidth / ratio
  return sampleAsciiEyeSeedsFromFrame({
    cols,
    rows,
    cellWidth,
    cellHeight,
    glyphIndices: frame.glyphIndices,
    shades: frame.shades,
    rectLeft: (viewportWidth - rectWidth) * 0.5,
    rectTop: (viewportHeight - rectHeight) * 0.5,
    rectWidth,
    rectHeight,
  })
}

export interface SpawnEyeSplitBurstParams {
  width: number
  height: number
  canvasViewportLeft?: number
  canvasViewportTop?: number
  clusters: readonly TelemetryClusterBox[]
  copyTargets?: readonly HeroCopyTarget[]
  eyeSplit?: AsciiEyeSplitPayload | null
  isCoarsePointer?: boolean
  seed?: number
}

function pickWeightedCluster(
  clusters: readonly TelemetryClusterBox[],
  cumulativeWeights: readonly number[],
  totalWeight: number,
  r: number,
): number {
  if (clusters.length === 0 || totalWeight <= 0) return -1
  const target = r * totalWeight
  for (let i = 0; i < cumulativeWeights.length; i += 1) {
    if (target <= cumulativeWeights[i]) return i
  }
  return clusters.length - 1
}

export function spawnEyeSplitBurst(
  pool: TelemetryParticlePool,
  {
    width,
    height,
    canvasViewportLeft = 0,
    canvasViewportTop = 0,
    clusters,
    copyTargets = [],
    eyeSplit,
    isCoarsePointer = false,
    seed,
  }: SpawnEyeSplitBurstParams,
): number {
  clearTelemetryParticlePool(pool)
  if (width <= 0 || height <= 0) return 0

  const effectiveSeed =
    seed !== undefined
      ? seed
      : Math.floor(Math.random() * 0xffffffff) ^ 0x9e3779b9
  const rand = createSeededRandom(effectiveSeed)

  const baseCount = Math.min(
    pool.capacity,
    getEyeSplitParticleCount(width, isCoarsePointer),
  )

  const isCompact =
    isCoarsePointer || width < TELEMETRY_FIELD_CONFIG.MOBILE_BREAKPOINT_PX

  const sourceSeeds = eyeSplit?.seeds ?? []
  const originX =
    eyeSplit !== undefined && eyeSplit !== null
      ? eyeSplit.originX - canvasViewportLeft
      : width * 0.5
  const originY =
    eyeSplit !== undefined && eyeSplit !== null
      ? eyeSplit.originY - canvasViewportTop
      : height * 0.44

  // Allocate 1:1 particles for every description character so lines never drop letters mid-morph
  const hasCopyTargets = copyTargets.length > 0
  const minClusterReserve = isCompact ? 110 : 180
  const copyBudget = hasCopyTargets
    ? Math.min(copyTargets.length, Math.max(0, pool.capacity - 80))
    : 0
  const targetCount = hasCopyTargets
    ? Math.min(pool.capacity, Math.max(baseCount, copyBudget + minClusterReserve))
    : baseCount
  const clusterBudget = Math.max(1, targetCount - copyBudget)

  const cumulativeWeights: number[] = []
  let totalWeight = 0
  for (let c = 0; c < clusters.length; c += 1) {
    const box = clusters[c]
    const w = Math.max(1, box.right - box.left)
    const h = Math.max(1, box.bottom - box.top)
    totalWeight += 2 * (w + h)
    cumulativeWeights.push(totalWeight)
  }

  const offsetMin = isCompact
    ? TELEMETRY_FIELD_CONFIG.MOBILE_OFFSET_MIN_PX
    : TELEMETRY_FIELD_CONFIG.PERIMETER_OFFSET_MIN_PX
  const offsetMax = isCompact
    ? TELEMETRY_FIELD_CONFIG.MOBILE_OFFSET_MAX_PX
    : TELEMETRY_FIELD_CONFIG.PERIMETER_OFFSET_MAX_PX

  const fallbackChars = '.:;+*#@/'
  const maxShadeIdx = MONOCHROME_PARTICLE_SHADES.length - 1

  // Pair each wrapped line of copyTargets with left-to-right sorted eye seeds so neighbors never cross in flight
  const orderedCopySeeds: AsciiEyeSeed[] = []
  if (hasCopyTargets && sourceSeeds.length > 0 && copyBudget > 0) {
    for (let k = 0; k < copyBudget; k += 1) {
      const seedIdx = Math.min(
        sourceSeeds.length - 1,
        Math.floor((k * sourceSeeds.length) / copyBudget),
      )
      orderedCopySeeds.push(sourceSeeds[seedIdx])
    }
    let lineStart = 0
    let lineY = copyTargets[0]?.y ?? 0
    for (let k = 1; k <= copyBudget; k += 1) {
      const tIdx =
        k < copyBudget
          ? Math.min(
              copyTargets.length - 1,
              Math.floor((k * copyTargets.length) / copyBudget),
            )
          : copyTargets.length
      const nextY = k < copyBudget ? copyTargets[tIdx].y : Number.POSITIVE_INFINITY
      if (k === copyBudget || Math.abs(nextY - lineY) > 6) {
        if (k - lineStart > 1) {
          const slice = orderedCopySeeds.slice(lineStart, k).sort((a, b) => a.x - b.x)
          for (let j = 0; j < slice.length; j += 1) {
            orderedCopySeeds[lineStart + j] = slice[j]
          }
        }
        lineStart = k
        lineY = nextY
      }
    }
  }

  let copyOrdinal = 0
  let clusterOrdinal = 0

  for (let i = 0; i < targetCount; i += 1) {
    const assignCopy =
      hasCopyTargets &&
      copyOrdinal < copyBudget &&
      (clusterOrdinal >= clusterBudget ||
        copyOrdinal / Math.max(1, copyBudget) <=
          clusterOrdinal / Math.max(1, clusterBudget))

    let sx: number
    let sy: number
    let charCode: number
    let shadeNorm: number

    if (sourceSeeds.length > 0) {
      const s =
        assignCopy && orderedCopySeeds.length > 0
          ? orderedCopySeeds[Math.min(orderedCopySeeds.length - 1, copyOrdinal)]
          : sourceSeeds[
              Math.min(
                sourceSeeds.length - 1,
                Math.floor(
                  (clusterOrdinal * sourceSeeds.length) /
                    Math.max(1, clusterBudget),
                ),
              )
            ]
      const seedJitter = assignCopy ? 0.4 : 1.5
      sx = s.x - canvasViewportLeft + (rand() - 0.5) * seedJitter
      sy = s.y - canvasViewportTop + (rand() - 0.5) * seedJitter
      charCode = s.charCode
      shadeNorm = clamp01(s.shade)
    } else {
      const a = rand() * Math.PI * 2
      const rx = (isCompact ? 90 : 180) * Math.sqrt(rand())
      const ry = (isCompact ? 46 : 86) * Math.sqrt(rand())
      sx = originX + Math.cos(a) * rx
      sy = originY + Math.sin(a) * ry
      charCode = fallbackChars.charCodeAt(i % fallbackChars.length)
      shadeNorm = 0.25 + rand() * 0.75
    }

    const dxOrigin = sx - originX
    const dyOrigin = sy - originY
    const radialDist = Math.hypot(dxOrigin, dyOrigin)
    const baseAngle =
      radialDist > 4 ? Math.atan2(dyOrigin, dxOrigin) : rand() * Math.PI * 2
    const jitterAngle = baseAngle + (rand() - 0.5) * 0.65

    pool.active[i] = 1
    pool.locked[i] = 0
    pool.glyphCode[i] = charCode
    pool.x[i] = sx
    pool.y[i] = sy
    pool.prevX[i] = sx
    pool.prevY[i] = sy
    pool.startX[i] = sx
    pool.startY[i] = sy
    pool.age[i] = 0
    pool.flightElapsed[i] = 0
    pool.shimmerPhase[i] = rand() * Math.PI * 2
    pool.shimmerFreq[i] = 1.15 + rand() * 1.4
    pool.alpha[i] = 0

    if (assignCopy) {
      const tIdx = Math.min(
        copyTargets.length - 1,
        Math.floor((copyOrdinal * copyTargets.length) / Math.max(1, copyBudget)),
      )
      copyOrdinal += 1
      const target = copyTargets[tIdx]
      const tx = target.x
      const ty = target.y
      const distToTarget = Math.hypot(tx - sx, ty - sy)
      const curveCap = isCompact ? 2.5 : 4.5
      const ribbonWave = Math.sin(
        (tIdx / Math.max(1, copyTargets.length)) * Math.PI * 2,
      )
      const curveAmp = Math.max(
        -curveCap,
        Math.min(curveCap, distToTarget * 0.012 * ribbonWave),
      )

      const maxAlpha = 0.94 + Math.max(0.2, shadeNorm) * 0.06
      const initTilt = (rand() - 0.5) * (isCompact ? 0.06 : 0.1)
      const shadeIdx = Math.min(
        maxShadeIdx,
        Math.max(4, Math.round(4 + shadeNorm * 3)),
      )

      pool.role[i] = 1
      pool.kind[i] = target.kind
      pool.shadeIdx[i] = shadeIdx
      pool.copyIsDisplay[i] = target.isDisplay ? 1 : 0
      pool.targetCharCode[i] = target.charCode
      pool.clusterIdx[i] = -1
      pool.perimU[i] = 0
      pool.perimSpeed[i] = 0
      pool.perimOffset[i] = 0
      pool.targetX[i] = tx
      pool.targetY[i] = ty
      pool.curveOffset[i] = curveAmp
      pool.vx[i] = Math.cos(jitterAngle) * 105
      pool.vy[i] = Math.sin(jitterAngle) * 105
      pool.tanX[i] = Math.cos(jitterAngle)
      pool.tanY[i] = Math.sin(jitterAngle)
      // Cohesive reading-order wave with uniform per-word flight keeps lines aligned mid-flight
      const orderWave =
        (tIdx / Math.max(1, copyTargets.length)) * (isCompact ? 0.055 : 0.085)
      pool.delay[i] = orderWave
      pool.splitDur[i] = 0.28 + rand() * 0.06
      const flightMin = isCompact
        ? TELEMETRY_FIELD_CONFIG.COPY_MOBILE_FLIGHT_MIN_SEC
        : TELEMETRY_FIELD_CONFIG.COPY_FLIGHT_MIN_SEC
      const flightMax = isCompact
        ? TELEMETRY_FIELD_CONFIG.COPY_MOBILE_FLIGHT_MAX_SEC
        : TELEMETRY_FIELD_CONFIG.COPY_FLIGHT_MAX_SEC
      pool.flightDur[i] =
        flightMin + rand() * Math.min(0.015, flightMax - flightMin)
      const holdMin = isCompact
        ? TELEMETRY_FIELD_CONFIG.COPY_MOBILE_HOLD_MIN_SEC
        : TELEMETRY_FIELD_CONFIG.COPY_HOLD_MIN_SEC
      const holdMax = isCompact
        ? TELEMETRY_FIELD_CONFIG.COPY_MOBILE_HOLD_MAX_SEC
        : TELEMETRY_FIELD_CONFIG.COPY_HOLD_MAX_SEC
      pool.holdDur[i] = holdMin + rand() * (holdMax - holdMin)
      const fadeMin = isCompact
        ? TELEMETRY_FIELD_CONFIG.COPY_MOBILE_FADE_MIN_SEC
        : TELEMETRY_FIELD_CONFIG.COPY_FADE_MIN_SEC
      const fadeMax = isCompact
        ? TELEMETRY_FIELD_CONFIG.COPY_MOBILE_FADE_MAX_SEC
        : TELEMETRY_FIELD_CONFIG.COPY_FADE_MAX_SEC
      pool.fadeDur[i] = fadeMin + rand() * (fadeMax - fadeMin)
      pool.radius[i] = 0.9
      pool.maxAlpha[i] = maxAlpha
      pool.glyphAlpha[i] = maxAlpha
      pool.glyphScale[i] = 0.9
      pool.glyphAngle[i] = initTilt
      pool.initialAngle[i] = initTilt
      continue
    }

    // Perimeter-locked monochrome speck / small dot
    const cIdx = pickWeightedCluster(
      clusters,
      cumulativeWeights,
      totalWeight,
      (clusterOrdinal + rand() * 0.85) / Math.max(1, clusterBudget),
    )
    clusterOrdinal += 1

    let perimU = rand()
    if (cIdx >= 0) {
      const box = clusters[cIdx]
      const bw = Math.max(2, box.right - box.left)
      const bh = Math.max(2, box.bottom - box.top)
      const bp = 2 * (bw + bh)
      if (rand() < 0.9) {
        const margin = 0.06 + rand() * 0.88
        const pick = rand() * bp
        if (pick < bw) {
          perimU = (margin * bw) / bp
        } else if (pick < bw + bh) {
          perimU = (bw + margin * bh) / bp
        } else if (pick < 2 * bw + bh) {
          perimU = (bw + bh + margin * bw) / bp
        } else {
          perimU = (2 * bw + bh + margin * bh) / bp
        }
      }
    }

    // Monochrome black, charcoal, silver-gray, and chalk-white shades derived from the ASCII eye
    const shadeRoll = rand()
    let shadeIdx: number
    if (shadeRoll < 0.24) {
      // Dark obsidian/black specks & dots visible over the crimson atmosphere glow
      shadeIdx = shadeRoll < 0.12 ? 0 : 1
    } else {
      shadeIdx = Math.min(
        maxShadeIdx,
        Math.max(2, Math.round(2 + shadeNorm * 4.4 + rand() * 1.1)),
      )
    }

    // Mix of fine dust specks (0.55..1.0px) and crisp small dots (1.15..1.9px)
    const isFineDust = rand() < 0.58
    const radius = isFineDust
      ? (isCompact ? 0.52 : 0.58) + rand() * 0.44
      : (isCompact ? 1.05 : 1.15) + rand() * 0.78

    const burstSpeed =
      (isCompact ? 105 : 135) + rand() * (isCompact ? 105 : 165)

    // Deep black/charcoal dots stay slightly fuller in opacity so they hold contrast cleanly
    const maxAlpha =
      shadeIdx <= 1
        ? 0.62 + rand() * 0.24
        : shadeIdx >= 6
          ? 0.42 + shadeNorm * 0.28
          : 0.34 + rand() * 0.28

    pool.role[i] = 0
    pool.kind[i] = shadeIdx <= 1 ? 0 : shadeIdx >= 5 ? 2 : 1
    pool.shadeIdx[i] = shadeIdx
    pool.copyIsDisplay[i] = 0
    pool.targetCharCode[i] = charCode
    pool.clusterIdx[i] = cIdx
    pool.perimU[i] = perimU
    pool.perimSpeed[i] = (rand() < 0.5 ? 1 : -1) * (0.0045 + rand() * 0.0085)
    pool.perimOffset[i] = offsetMin + rand() * (offsetMax - offsetMin)
    pool.targetX[i] = sx
    pool.targetY[i] = sy
    pool.curveOffset[i] = 0
    pool.vx[i] = Math.cos(jitterAngle) * burstSpeed
    pool.vy[i] = Math.sin(jitterAngle) * burstSpeed
    pool.tanX[i] = Math.cos(jitterAngle)
    pool.tanY[i] = Math.sin(jitterAngle)
    pool.delay[i] = Math.min(0.22, (radialDist / 260) * 0.09 + rand() * 0.12)
    pool.splitDur[i] = 0.34 + rand() * 0.18
    pool.flightDur[i] = 1.05 + rand() * 0.55
    pool.holdDur[i] =
      TELEMETRY_FIELD_CONFIG.HOLD_MIN_SEC +
      rand() *
        (TELEMETRY_FIELD_CONFIG.HOLD_MAX_SEC -
          TELEMETRY_FIELD_CONFIG.HOLD_MIN_SEC)
    pool.fadeDur[i] = 1.0 + rand() * 0.48
    pool.radius[i] = radius
    pool.maxAlpha[i] = maxAlpha
    pool.glyphAlpha[i] = maxAlpha
    pool.glyphScale[i] = 1
    pool.glyphAngle[i] = 0
    pool.initialAngle[i] = 0
  }

  pool.activeCount = targetCount
  pool.lockedCount = 0
  pool.formedCount = copyOrdinal
  return targetCount
}

function repelOutOfBoxInto(
  x: number,
  y: number,
  vx: number,
  vy: number,
  cb: TelemetryClusterBox,
  tx?: number,
  ty?: number,
): void {
  const bLeft = cb.left - 2
  const bTop = cb.top - 2
  const bRight = cb.right + 2
  const bBottom = cb.bottom + 2
  if (x <= bLeft || x >= bRight || y <= bTop || y >= bBottom) {
    _repelScratch.x = x
    _repelScratch.y = y
    _repelScratch.vx = vx
    _repelScratch.vy = vy
    return
  }
  const bcx = (bLeft + bRight) * 0.5
  const bcy = (bTop + bBottom) * 0.5
  const bhw = (bRight - bLeft) * 0.5
  const bhh = (bBottom - bTop) * 0.5
  const qx = Math.abs(x - bcx) - bhw
  const qy = Math.abs(y - bcy) - bhh
  let nx = 0
  let ny = 0
  let pen = 0
  if (qx > qy) {
    nx = x >= bcx ? 1 : -1
    pen = -qx + 2
  } else {
    ny = y >= bcy ? 1 : -1
    pen = -qy + 2
  }
  const nxPos = x + nx * pen
  const nyPos = y + ny * pen
  const vn = vx * nx + vy * ny
  let outVx = vx
  let outVy = vy
  if (vn < 0) {
    outVx -= nx * vn * 1.15
    outVy -= ny * vn * 1.15
  }
  // Smooth tangential bypass around blocking boxes without frantic speed spikes
  if (tx !== undefined && ty !== undefined) {
    if (ny !== 0) {
      const steerX = Math.abs(tx - bcx) > 12 ? tx - bcx : x - bcx
      const sideDir = steerX >= 0 ? 1 : -1
      if (Math.abs(outVx) < 235) {
        outVx = sideDir * 235
      }
    } else if (nx !== 0) {
      const steerY = Math.abs(ty - bcy) > 12 ? ty - bcy : y - bcy
      const sideDir = steerY >= 0 ? 1 : -1
      if (Math.abs(outVy) < 235) {
        outVy = sideDir * 235
      }
    }
  }
  _repelScratch.x = nxPos
  _repelScratch.y = nyPos
  _repelScratch.vx = outVx
  _repelScratch.vy = outVy
}

export function stepTelemetryParticlePool(
  pool: TelemetryParticlePool,
  clusters: readonly TelemetryClusterBox[],
  dt: number,
  width: number,
  height: number,
  copyBox?: TelemetryClusterBox | null,
): number {
  const safeDt = Math.min(0.05, Math.max(0, dt))
  const cap = pool.capacity
  const clusterCount = clusters.length
  const vPad = TELEMETRY_FIELD_CONFIG.VIEWPORT_PAD_PX
  const maxXBound = Math.max(vPad + 1, width - vPad)
  const maxYBound = Math.max(vPad + 1, height - vPad)

  let alive = 0
  let lockedTotal = 0
  let formingTotal = 0

  for (let i = 0; i < cap; i += 1) {
    if (pool.active[i] === 0) continue

    const nextAge = pool.age[i] + safeDt
    pool.age[i] = nextAge

    const role = pool.role[i]
    const delay = pool.delay[i]
    if (nextAge < delay) {
      pool.glyphAlpha[i] = pool.maxAlpha[i]
      pool.alpha[i] = 0
      alive += 1
      if (role === 1) formingTotal += 1
      continue
    }

    const activeAge = nextAge - delay
    let x = pool.x[i]
    let y = pool.y[i]
    pool.prevX[i] = x
    pool.prevY[i] = y

    // Role 1: Smooth unhurried arc from ASCII eye glyph into aligned description letter
    if (role === 1) {
      if (pool.locked[i] === 1) {
        const lockElapsed = pool.flightElapsed[i] + safeDt
        pool.flightElapsed[i] = lockElapsed
        const holdDur = pool.holdDur[i]
        const fadeDur = pool.fadeDur[i]
        if (lockElapsed >= holdDur + fadeDur) {
          pool.active[i] = 0
          pool.locked[i] = 0
          pool.alpha[i] = 0
          pool.glyphAlpha[i] = 0
          continue
        }

        const fadeT =
          lockElapsed > holdDur
            ? clamp01((lockElapsed - holdDur) / fadeDur)
            : 0
        const fadeRatio = 1 - smoothstep(0, 1, fadeT)
        pool.x[i] = pool.targetX[i]
        pool.y[i] = pool.targetY[i]
        pool.vx[i] = 0
        pool.vy[i] = 0
        pool.glyphScale[i] = 1
        pool.glyphAngle[i] = 0
        pool.alpha[i] = 0
        pool.glyphAlpha[i] = pool.maxAlpha[i] * fadeRatio

        alive += 1
        formingTotal += 1
        continue
      }

      const flightAge = pool.flightElapsed[i] + safeDt
      pool.flightElapsed[i] = flightAge
      const flightDur = pool.flightDur[i]
      const u = clamp01(flightAge / flightDur)
      const e = easeInOutCubic(u)

      const sx = pool.startX[i]
      const sy = pool.startY[i]
      const tx = pool.targetX[i]
      const ty = pool.targetY[i]
      const dx = tx - sx
      const dy = ty - sy
      const dist = Math.hypot(dx, dy) || 1
      const perpX = -dy / dist
      const perpY = dx / dist
      const arc = Math.pow(Math.sin(Math.PI * u), 1.45) * pool.curveOffset[i]

      const nextX = sx + dx * e + perpX * arc
      const nextY = sy + dy * e + perpY * arc

      const stepVx = safeDt > 1e-4 ? (nextX - x) / safeDt : dx
      const stepVy = safeDt > 1e-4 ? (nextY - y) / safeDt : dy
      const spd = Math.hypot(stepVx, stepVy)
      if (spd > 2) {
        pool.tanX[i] = stepVx / spd
        pool.tanY[i] = stepVy / spd
      }
      pool.vx[i] = stepVx
      pool.vy[i] = stepVy
      pool.x[i] = nextX
      pool.y[i] = nextY

      // Smoothly crossfade from splitting eye glyph into aligned target letter early in flight
      const morphU = TELEMETRY_FIELD_CONFIG.COPY_GLYPH_MORPH_U
      if (u < morphU) {
        const eyeFadeOut = 1 - smoothstep(morphU * 0.45, morphU, u) * 0.64
        pool.glyphAlpha[i] = pool.maxAlpha[i] * eyeFadeOut
      } else {
        pool.glyphCode[i] = pool.targetCharCode[i]
        const letterFadeIn = 0.36 + 0.64 * smoothstep(morphU, morphU + 0.28, u)
        pool.glyphAlpha[i] = pool.maxAlpha[i] * letterFadeIn
      }

      // Zero line/bar strokes during letter flight
      pool.alpha[i] = 0
      pool.glyphScale[i] = 0.9 + 0.1 * easeOutCubic(u)
      pool.glyphAngle[i] =
        pool.initialAngle[i] * (1 - easeOutCubic(clamp01(u / 0.62)))

      if (u >= 1) {
        pool.locked[i] = 1
        pool.flightElapsed[i] = 0
        pool.glyphCode[i] = pool.targetCharCode[i]
        pool.glyphScale[i] = 1
        pool.glyphAngle[i] = 0
        pool.alpha[i] = 0
        pool.glyphAlpha[i] = pool.maxAlpha[i]
      }

      alive += 1
      formingTotal += 1
      continue
    }

    // Fallback free fade if no telemetry clusters were mounted
    if (clusterCount === 0) {
      const fallbackLife = 2.8
      if (activeAge >= fallbackLife) {
        pool.active[i] = 0
        pool.alpha[i] = 0
        pool.glyphAlpha[i] = 0
        continue
      }
      const damp = Math.exp(-1.5 * safeDt)
      const vx = pool.vx[i] * damp
      const vy = pool.vy[i] * damp
      x += vx * safeDt
      y += vy * safeDt
      pool.x[i] = x
      pool.y[i] = y
      pool.vx[i] = vx
      pool.vy[i] = vy
      const tNorm = activeAge / fallbackLife
      const glyphFade = Math.max(0, 1 - activeAge / pool.splitDur[i])
      pool.glyphAlpha[i] = pool.maxAlpha[i] * glyphFade
      pool.alpha[i] = pool.maxAlpha[i] * (1 - glyphFade) * Math.max(0, 1 - tNorm)
      alive += 1
      continue
    }

    const rawCIdx = pool.clusterIdx[i]
    const cIdx =
      rawCIdx >= 0 && rawCIdx < clusterCount ? rawCIdx : i % clusterCount
    const box = clusters[cIdx]
    const pad = pool.perimOffset[i]

    let padL = pad
    let padT = pad
    let padR = pad
    let padB = pad
    for (let b = 0; b < clusterCount; b += 1) {
      if (b === cIdx) continue
      const ob = clusters[b]
      const hOverlap = ob.right > box.left - pad && ob.left < box.right + pad
      const vOverlap = ob.bottom > box.top - pad && ob.top < box.bottom + pad
      if (hOverlap) {
        if (ob.bottom <= box.top + 2) {
          padT = Math.min(padT, Math.max(3, (box.top - ob.bottom) * 0.44))
        }
        if (ob.top >= box.bottom - 2) {
          padB = Math.min(padB, Math.max(3, (ob.top - box.bottom) * 0.44))
        }
      }
      if (vOverlap) {
        if (ob.right <= box.left + 2) {
          padL = Math.min(padL, Math.max(3, (box.left - ob.right) * 0.44))
        }
        if (ob.left >= box.right - 2) {
          padR = Math.min(padR, Math.max(3, (ob.left - box.right) * 0.44))
        }
      }
    }

    const expL = Math.max(vPad, box.left - padL)
    const expT = Math.max(vPad, box.top - padT)
    const expR = Math.min(maxXBound, box.right + padR)
    const expB = Math.min(maxYBound, box.bottom + padB)
    const dirSign = pool.perimSpeed[i] < 0 ? -1 : 1

    if (pool.locked[i] === 1) {
      const lockElapsed = pool.flightElapsed[i] + safeDt
      pool.flightElapsed[i] = lockElapsed

      const holdDur = pool.holdDur[i]
      const fadeDur = pool.fadeDur[i]
      if (lockElapsed >= holdDur + fadeDur) {
        pool.active[i] = 0
        pool.locked[i] = 0
        pool.alpha[i] = 0
        pool.glyphAlpha[i] = 0
        continue
      }

      const nextU = (pool.perimU[i] + pool.perimSpeed[i] * safeDt + 1) % 1
      pool.perimU[i] = nextU
      sampleRoundedPerimeterInto(expL, expT, expR, expB, nextU, dirSign)
      const tx = _perimScratch.tx
      const ty = _perimScratch.ty
      const utx = _perimScratch.utx
      const uty = _perimScratch.uty

      // Gentle critically damped spring glides specks around the perimeter
      const spring = 96
      const damp = Math.exp(-13 * safeDt)
      let vx = pool.vx[i] * damp + (tx - x) * spring * safeDt
      let vy = pool.vy[i] * damp + (ty - y) * spring * safeDt
      x += vx * safeDt
      y += vy * safeDt

      for (let b = 0; b < clusterCount; b += 1) {
        repelOutOfBoxInto(x, y, vx, vy, clusters[b])
        x = _repelScratch.x
        y = _repelScratch.y
        vx = _repelScratch.vx
        vy = _repelScratch.vy
      }

      const driftX = x - tx
      const driftY = y - ty
      const driftDist = Math.hypot(driftX, driftY)
      if (driftDist > 3.5 && lockElapsed > 0.22) {
        const pullScale = 3.5 / driftDist
        x = tx + driftX * pullScale
        y = ty + driftY * pullScale
        vx *= 0.72
        vy *= 0.72
      }

      const dot = pool.tanX[i] * utx + pool.tanY[i] * uty
      const alignUtx = dot < 0 ? -utx : utx
      const alignUty = dot < 0 ? -uty : uty
      const alignRate = Math.min(1, 14 * safeDt)
      const ntx = pool.tanX[i] + (alignUtx - pool.tanX[i]) * alignRate
      const nty = pool.tanY[i] + (alignUty - pool.tanY[i]) * alignRate
      const tLen = Math.hypot(ntx, nty)
      if (tLen > 1e-4) {
        pool.tanX[i] = ntx / tLen
        pool.tanY[i] = nty / tLen
      } else {
        pool.tanX[i] = alignUtx
        pool.tanY[i] = alignUty
      }

      pool.x[i] = x
      pool.y[i] = y
      pool.vx[i] = vx
      pool.vy[i] = vy

      const shimmer =
        0.78 +
        0.22 * Math.sin(nextAge * pool.shimmerFreq[i] + pool.shimmerPhase[i])
      const fadeT =
        lockElapsed > holdDur
          ? clamp01((lockElapsed - holdDur) / fadeDur)
          : 0
      const fadeRatio = 1 - smoothstep(0, 1, fadeT)
      pool.glyphAlpha[i] = 0
      pool.alpha[i] = pool.maxAlpha[i] * shimmer * fadeRatio

      alive += 1
      lockedTotal += 1
      continue
    }

    // Phase A/B for Role 0: Unhurried eye glyph split -> curved drift onto outer perimeter
    const flightAge = pool.flightElapsed[i] + safeDt
    pool.flightElapsed[i] = flightAge
    const splitDur = pool.splitDur[i]

    sampleRoundedPerimeterInto(expL, expT, expR, expB, pool.perimU[i], dirSign)
    const tx = _perimScratch.tx
    const ty = _perimScratch.ty
    const utx = _perimScratch.utx
    const uty = _perimScratch.uty

    const dxT = tx - x
    const dyT = ty - y
    const distT = Math.hypot(dxT, dyT)

    const rawSteer = clamp01((flightAge - splitDur * 0.28) / (splitDur * 1.25))
    const steerBlend = rawSteer * rawSteer * (3 - 2 * rawSteer)

    const curSpd = Math.hypot(pool.vx[i], pool.vy[i])
    const curVx = curSpd > 2 ? pool.vx[i] / curSpd : pool.tanX[i]
    const curVy = curSpd > 2 ? pool.vy[i] / curSpd : pool.tanY[i]
    const dotFlow = curVx * utx + curVy * uty
    const flowUtx = dotFlow < 0 ? -utx : utx
    const flowUty = dotFlow < 0 ? -uty : uty

    const pullSpeed = Math.min(540, 125 + distT * 2.5)
    const swirlScale = smoothstep(200, 14, distT) * 60
    const desVx =
      (dxT / Math.max(1, distT)) * pullSpeed + flowUtx * swirlScale
    const desVy =
      (dyT / Math.max(1, distT)) * pullSpeed + flowUty * swirlScale

    const kSteer = Math.min(1, (3.4 + 6.8 * steerBlend) * safeDt)
    let vx = pool.vx[i] + (desVx - pool.vx[i]) * kSteer
    let vy = pool.vy[i] + (desVy - pool.vy[i]) * kSteer

    x += vx * safeDt
    y += vy * safeDt

    for (let b = 0; b < clusterCount; b += 1) {
      repelOutOfBoxInto(x, y, vx, vy, clusters[b], tx, ty)
      x = _repelScratch.x
      y = _repelScratch.y
      vx = _repelScratch.vx
      vy = _repelScratch.vy
    }
    if (copyBox) {
      repelOutOfBoxInto(x, y, vx, vy, copyBox, tx, ty)
      x = _repelScratch.x
      y = _repelScratch.y
      vx = _repelScratch.vx
      vy = _repelScratch.vy
    }

    const spd = Math.hypot(vx, vy)
    const velUx = spd > 2 ? vx / spd : pool.tanX[i]
    const velUy = spd > 2 ? vy / spd : pool.tanY[i]
    const postDist = Math.hypot(tx - x, ty - y)
    const edgeAlignWeight = smoothstep(220, 16, postDist)
    const dotEdge = velUx * utx + velUy * uty
    const nearUtx = dotEdge < 0 ? -utx : utx
    const nearUty = dotEdge < 0 ? -uty : uty
    const targetOrientX = velUx + (nearUtx - velUx) * edgeAlignWeight
    const targetOrientY = velUy + (nearUty - velUy) * edgeAlignWeight
    const dotCur =
      pool.tanX[i] * targetOrientX + pool.tanY[i] * targetOrientY
    const curTargetX = dotCur < 0 ? -targetOrientX : targetOrientX
    const curTargetY = dotCur < 0 ? -targetOrientY : targetOrientY
    const orientRate = Math.min(1, (10 + 5 * edgeAlignWeight) * safeDt)
    const nextTanX = pool.tanX[i] + (curTargetX - pool.tanX[i]) * orientRate
    const nextTanY = pool.tanY[i] + (curTargetY - pool.tanY[i]) * orientRate
    const nextTanLen = Math.hypot(nextTanX, nextTanY)
    if (nextTanLen > 1e-4) {
      pool.tanX[i] = nextTanX / nextTanLen
      pool.tanY[i] = nextTanY / nextTanLen
    }

    if (
      (flightAge > 0.45 && postDist < 10) ||
      flightAge >= TELEMETRY_FIELD_CONFIG.LOCK_FALLBACK_SEC
    ) {
      pool.locked[i] = 1
      pool.flightElapsed[i] = 0
      lockedTotal += 1
    }

    pool.x[i] = x
    pool.y[i] = y
    pool.vx[i] = vx
    pool.vy[i] = vy

    const morphProgress = Math.min(1, activeAge / splitDur)
    const glyphFade = Math.max(0, 1 - morphProgress)
    pool.glyphAlpha[i] = pool.maxAlpha[i] * glyphFade
    pool.alpha[i] = pool.maxAlpha[i] * Math.min(1, morphProgress * 1.15)

    alive += 1
  }

  pool.activeCount = alive
  pool.lockedCount = lockedTotal
  pool.formedCount = formingTotal
  return alive
}
