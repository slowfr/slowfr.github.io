export type TelemetryClusterId =
  | 'clock'
  | 'weather-temp'
  | 'weather-moon'
  | 'weather-solar'
  | 'discord'
  | 'spotify'

export const TELEMETRY_FIELD_CONFIG = {
  POOL_CAPACITY: 900,
  DESKTOP_BURST_COUNT: 760,
  TABLET_BURST_COUNT: 420,
  COARSE_TABLET_BURST_COUNT: 320,
  MOBILE_BURST_COUNT: 240,
  DESKTOP_BREAKPOINT_PX: 1024,
  MOBILE_BREAKPOINT_PX: 640,
  OFFSCREEN_MARGIN_PX: 72,
} as const

export interface TelemetryParticlePool {
  capacity: number
  activeCount: number
  active: Uint8Array
  kind: Uint8Array
  x: Float32Array
  y: Float32Array
  prevX: Float32Array
  prevY: Float32Array
  vx: Float32Array
  vy: Float32Array
  age: Float32Array
  delay: Float32Array
  life: Float32Array
  drag: Float32Array
  turbPhase: Float32Array
  turbFreq: Float32Array
  turbAmp: Float32Array
  length: Float32Array
  thickness: Float32Array
  maxAlpha: Float32Array
  alpha: Float32Array
}

export function getBurstParticleCount(
  viewportWidth: number,
  isCoarsePointer = false,
): number {
  if (viewportWidth < TELEMETRY_FIELD_CONFIG.MOBILE_BREAKPOINT_PX) {
    return TELEMETRY_FIELD_CONFIG.MOBILE_BURST_COUNT
  }
  if (isCoarsePointer) {
    return TELEMETRY_FIELD_CONFIG.COARSE_TABLET_BURST_COUNT
  }
  if (viewportWidth < TELEMETRY_FIELD_CONFIG.DESKTOP_BREAKPOINT_PX) {
    return TELEMETRY_FIELD_CONFIG.TABLET_BURST_COUNT
  }
  return TELEMETRY_FIELD_CONFIG.DESKTOP_BURST_COUNT
}

function createSeededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1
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
    active: new Uint8Array(capacity),
    kind: new Uint8Array(capacity),
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    prevX: new Float32Array(capacity),
    prevY: new Float32Array(capacity),
    vx: new Float32Array(capacity),
    vy: new Float32Array(capacity),
    age: new Float32Array(capacity),
    delay: new Float32Array(capacity),
    life: new Float32Array(capacity),
    drag: new Float32Array(capacity),
    turbPhase: new Float32Array(capacity),
    turbFreq: new Float32Array(capacity),
    turbAmp: new Float32Array(capacity),
    length: new Float32Array(capacity),
    thickness: new Float32Array(capacity),
    maxAlpha: new Float32Array(capacity),
    alpha: new Float32Array(capacity),
  }
}

export function clearTelemetryParticlePool(pool: TelemetryParticlePool): void {
  pool.active.fill(0)
  pool.alpha.fill(0)
  pool.activeCount = 0
}

export interface SpawnRandomSpreadBurstParams {
  width: number
  height: number
  originX?: number
  originY?: number
  isCoarsePointer?: boolean
  seed?: number
}

export function spawnRandomSpreadBurst(
  pool: TelemetryParticlePool,
  {
    width,
    height,
    originX = width * 0.44,
    originY = height * 0.42,
    isCoarsePointer = false,
    seed,
  }: SpawnRandomSpreadBurstParams,
): number {
  clearTelemetryParticlePool(pool)
  if (width <= 0 || height <= 0) return 0

  const effectiveSeed =
    seed !== undefined
      ? seed
      : Math.floor(Math.random() * 0xffffffff) ^ 0x9e3779b9
  const rand = createSeededRandom(effectiveSeed)

  const targetCount = Math.min(
    pool.capacity,
    getBurstParticleCount(width, isCoarsePointer),
  )
  const isCompact =
    isCoarsePointer || width < TELEMETRY_FIELD_CONFIG.MOBILE_BREAKPOINT_PX

  for (let i = 0; i < targetCount; i += 1) {
    const angle = rand() * Math.PI * 2
    const radius = 2 + Math.pow(rand(), 0.65) * (isCompact ? 26 : 44)
    const sx = originX + Math.cos(angle) * radius
    const sy = originY + Math.sin(angle) * radius

    const energyBand = rand()
    let speed: number
    if (energyBand < 0.24) {
      // Sharp outer shockwave streaks sweeping across the full hero canvas
      speed = (isCompact ? 540 : 840) + rand() * (isCompact ? 420 : 680)
    } else if (energyBand < 0.76) {
      // Expansive mid-field dispersion streaks
      speed = (isCompact ? 240 : 380) + rand() * (isCompact ? 300 : 460)
    } else {
      // Slower lingering embers & dust drifting across the background
      speed = (isCompact ? 80 : 120) + rand() * (isCompact ? 150 : 230)
    }

    const kindRoll = rand()
    let kind: 0 | 1 | 2
    if (kindRoll < 0.17) {
      kind = 1 // restrained signature crimson streak (#d71921)
    } else if (kindRoll < 0.43) {
      kind = 2 // dot-matrix spark
    } else {
      kind = 0 // restrained bone/ink streak (#f4f4f0)
    }

    pool.active[i] = 1
    pool.kind[i] = kind
    pool.x[i] = sx
    pool.y[i] = sy
    pool.prevX[i] = sx
    pool.prevY[i] = sy
    pool.vx[i] = Math.cos(angle) * speed
    pool.vy[i] = Math.sin(angle) * speed
    pool.age[i] = 0
    pool.delay[i] = Math.pow(rand(), 1.85) * 0.16
    pool.life[i] = 2.5 + rand() * 2.0
    pool.drag[i] = 1.05 + rand() * 1.15
    pool.turbPhase[i] = rand() * Math.PI * 2
    pool.turbFreq[i] = 1.4 + rand() * 2.4
    pool.turbAmp[i] = (isCompact ? 24 : 36) + rand() * (isCompact ? 32 : 48)
    pool.length[i] =
      kind === 2
        ? 1.5 + rand() * 1.8
        : (isCompact ? 5.5 : 7.5) + rand() * (isCompact ? 6.5 : 9.5)
    pool.thickness[i] =
      kind === 1
        ? 1.15 + rand() * 0.5
        : kind === 2
          ? 1.2 + rand() * 0.85
          : 0.9 + rand() * 0.45
    pool.maxAlpha[i] =
      kind === 1 ? 0.36 + rand() * 0.26 : 0.22 + rand() * 0.24
    pool.alpha[i] = 0
  }

  pool.activeCount = targetCount
  return targetCount
}

export function stepTelemetryParticlePool(
  pool: TelemetryParticlePool,
  dt: number,
  width: number,
  height: number,
): number {
  const safeDt = Math.min(0.05, Math.max(0, dt))
  const margin = TELEMETRY_FIELD_CONFIG.OFFSCREEN_MARGIN_PX
  const minX = -margin
  const maxX = width + margin
  const minY = -margin
  const maxY = height + margin
  const cap = pool.capacity

  let alive = 0

  for (let i = 0; i < cap; i += 1) {
    if (pool.active[i] === 0) continue

    const nextAge = pool.age[i] + safeDt
    pool.age[i] = nextAge

    const delay = pool.delay[i]
    if (nextAge < delay) {
      pool.alpha[i] = 0
      alive += 1
      continue
    }

    const activeAge = nextAge - delay
    const life = pool.life[i]
    if (activeAge >= life) {
      pool.active[i] = 0
      pool.alpha[i] = 0
      continue
    }

    let x = pool.x[i]
    let y = pool.y[i]
    pool.prevX[i] = x
    pool.prevY[i] = y

    const phase = pool.turbPhase[i] + activeAge * pool.turbFreq[i]
    const amp = pool.turbAmp[i]
    const ax = Math.cos(phase) * amp + Math.sin(phase * 0.57) * (amp * 0.35)
    const ay = Math.sin(phase * 1.19) * amp + 8

    const damp = Math.exp(-pool.drag[i] * safeDt)
    const vx = pool.vx[i] * damp + ax * safeDt
    const vy = pool.vy[i] * damp + ay * safeDt

    x += vx * safeDt
    y += vy * safeDt

    if (x < minX || x > maxX || y < minY || y > maxY) {
      pool.active[i] = 0
      pool.alpha[i] = 0
      continue
    }

    pool.x[i] = x
    pool.y[i] = y
    pool.vx[i] = vx
    pool.vy[i] = vy

    const progress = activeAge / life
    const enterT = Math.min(1, activeAge / 0.065)
    const exitT = Math.pow(Math.max(0, 1 - progress), 1.35)
    pool.alpha[i] = pool.maxAlpha[i] * enterT * exitT

    alive += 1
  }

  pool.activeCount = alive
  return alive
}
