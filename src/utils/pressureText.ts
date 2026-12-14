export interface CharRestMetric {
  cx: number
  cy: number
  width: number
}

export interface PressureCharTarget {
  tx: number
  ty: number
  wght: number
  wdth: number
  opsz: number
  intensity: number
}

export interface CharSpringState extends PressureCharTarget {
  vtx: number
  vty: number
}

export interface PressureTextConfig {
  radiusPx: number
  outerDecayPx: number
  lineTolerancePx: number
  restWeight: number
  activeWeight: number
  restWidth: number
  activeWidth: number
  opsz: number
  widthExpandRatio: number
  minStrokeGainPx: number
  extraPushXPx: number
  liftYPx: number
  springStiffness: number
  springDamping: number
  morphAttackRate: number
  morphReleaseRate: number
}

export const PRESSURE_TEXT_CONFIG: PressureTextConfig = {
  radiusPx: 132,
  outerDecayPx: 380,
  lineTolerancePx: 18,
  restWeight: 200,
  activeWeight: 800,
  restWidth: 76,
  activeWidth: 100,
  opsz: 40,
  widthExpandRatio: 0.54,
  minStrokeGainPx: 2.4,
  extraPushXPx: 2.5,
  liftYPx: -1.5,
  springStiffness: 280,
  springDamping: 32,
  morphAttackRate: 16,
  morphReleaseRate: 12,
}

export interface QuoteWordToken {
  word: string
  chars: string[]
  trailingSpace: boolean
}

export function splitQuoteWords(text: string): QuoteWordToken[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  return words.map((word, index) => ({
    word,
    chars: Array.from(word),
    trailingSpace: index < words.length - 1,
  }))
}

export function formatQuoteVariationSettings(
  wght: number,
  wdth: number,
  opsz: number = PRESSURE_TEXT_CONFIG.opsz,
): string {
  return `"wght" ${wght.toFixed(1)}, "wdth" ${wdth.toFixed(1)}, "opsz" ${opsz.toFixed(1)}`
}

export function createCharSpringStates(
  count: number,
  config: PressureTextConfig = PRESSURE_TEXT_CONFIG,
): CharSpringState[] {
  const states: CharSpringState[] = new Array(count)
  for (let i = 0; i < count; i += 1) {
    states[i] = {
      tx: 0,
      vtx: 0,
      ty: 0,
      vty: 0,
      wght: config.restWeight,
      wdth: config.restWidth,
      opsz: config.opsz,
      intensity: 0,
    }
  }
  return states
}

export interface PressureScratch {
  intensities: Float64Array
  extraWidths: Float64Array
  capacity: number
}

export interface PressureLayerVisuals {
  baseOpacity: number
  accentOpacity: number
  baseScaleX: number
  baseScaleY: number
  accentScaleX: number
  accentScaleY: number
}

export function createPressureScratch(capacity = 0): PressureScratch {
  const safeCap = Math.max(0, capacity)
  return {
    intensities: new Float64Array(safeCap),
    extraWidths: new Float64Array(safeCap),
    capacity: safeCap,
  }
}

export function createPressureTargetArray(
  count: number,
  config: PressureTextConfig = PRESSURE_TEXT_CONFIG,
): PressureCharTarget[] {
  const targets: PressureCharTarget[] = new Array(count)
  for (let i = 0; i < count; i += 1) {
    targets[i] = {
      tx: 0,
      ty: 0,
      wght: config.restWeight,
      wdth: config.restWidth,
      opsz: config.opsz,
      intensity: 0,
    }
  }
  return targets
}

export function computePressureLayerVisualsInto(
  intensity: number,
  out: PressureLayerVisuals,
): PressureLayerVisuals {
  const t = clamp(intensity, 0, 1)
  out.baseOpacity = clamp(1 - t * 2.1, 0, 1)
  out.accentOpacity = t <= 0.002 ? 0 : clamp(Math.pow(t, 0.68) * 1.15, 0, 1)
  out.baseScaleX = 1 + 0.45 * t
  out.baseScaleY = 1 + 0.02 * t
  out.accentScaleX = 0.65 + 0.35 * t
  out.accentScaleY = 0.98 + 0.02 * t
  return out
}

export function computePressureLayerVisuals(intensity: number): PressureLayerVisuals {
  return computePressureLayerVisualsInto(intensity, {
    baseOpacity: 1,
    accentOpacity: 0,
    baseScaleX: 1,
    baseScaleY: 1,
    accentScaleX: 0.65,
    accentScaleY: 0.98,
  })
}

export interface QuoteDisplayTypography {
  minRem: number
  fluidVw: number
  maxRem: number
  fontSize: string
  lineHeight: number
  letterSpacingEm: number
}

export function computeQuoteDisplayTypography(text: string): QuoteDisplayTypography {
  const len = Math.max(1, text.trim().length)
  const t = clamp((len - 12) / (68 - 12), 0, 1)
  const inv = Math.pow(1 - t, 1.4)

  const minRem = Number((1.85 + 1.8 * inv).toFixed(3))
  const fluidVw = Number((4.1 + 4.95 * inv).toFixed(3))
  const maxRem = Number((3.7 + 4.45 * inv).toFixed(3))
  const lineHeight = Number((1.17 - 0.08 * inv).toFixed(3))
  const letterSpacingEm = Number((-0.004 - 0.018 * inv).toFixed(4))

  return {
    minRem,
    fluidVw,
    maxRem,
    fontSize: `clamp(${minRem}rem, ${fluidVw}vw, ${maxRem}rem)`,
    lineHeight,
    letterSpacingEm,
  }
}

export function scalePressureConfigForFontSize(
  fontSizePx: number,
  baseConfig: PressureTextConfig = PRESSURE_TEXT_CONFIG,
): PressureTextConfig {
  if (!Number.isFinite(fontSizePx) || fontSizePx <= 0) {
    return baseConfig
  }
  const linearScale = clamp(fontSizePx / 38, 0.75, 4.5)
  const radiusScale = Math.pow(linearScale, 0.7)
  const verticalLiftScale = Math.pow(linearScale, 0.75)
  return {
    ...baseConfig,
    radiusPx: baseConfig.radiusPx * radiusScale,
    outerDecayPx: baseConfig.outerDecayPx * radiusScale,
    lineTolerancePx: baseConfig.lineTolerancePx * linearScale,
    minStrokeGainPx: baseConfig.minStrokeGainPx * linearScale,
    extraPushXPx: baseConfig.extraPushXPx * linearScale,
    liftYPx: baseConfig.liftYPx * verticalLiftScale,
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function smoothSideSign(dx: number, charWidth: number): number {
  const halfSpan = Math.max(8, charWidth * 0.5)
  return Math.tanh(dx / halfSpan)
}

function fracRightOfPointer(x: number, charWidth: number, pointerX: number): number {
  const halfSpan = Math.max(10, charWidth * 0.65)
  return 0.5 * (1 + Math.tanh((x - pointerX) / halfSpan))
}

export function computePressureTargetsInto(
  chars: readonly CharRestMetric[],
  pointerX: number,
  pointerY: number,
  hoverBlend: number,
  outTargets: PressureCharTarget[],
  scratch: PressureScratch,
  config: PressureTextConfig = PRESSURE_TEXT_CONFIG,
): void {
  const count = chars.length
  if (count === 0) return

  if (outTargets.length < count) {
    for (let i = outTargets.length; i < count; i += 1) {
      outTargets.push({
        tx: 0,
        ty: 0,
        wght: config.restWeight,
        wdth: config.restWidth,
        opsz: config.opsz,
        intensity: 0,
      })
    }
  }

  if (
    hoverBlend <= 0.001 ||
    !Number.isFinite(pointerX) ||
    !Number.isFinite(pointerY)
  ) {
    for (let i = 0; i < count; i += 1) {
      const target = outTargets[i]
      target.tx = 0
      target.ty = 0
      target.wght = config.restWeight
      target.wdth = config.restWidth
      target.opsz = config.opsz
      target.intensity = 0
    }
    return
  }

  if (scratch.capacity < count) {
    scratch.intensities = new Float64Array(count)
    scratch.extraWidths = new Float64Array(count)
    scratch.capacity = count
  }

  const { intensities, extraWidths } = scratch
  const blend = clamp(hoverBlend, 0, 1)
  const radius = Math.max(1, config.radiusPx)

  for (let i = 0; i < count; i += 1) {
    const c = chars[i]
    if (
      !Number.isFinite(c.cx) ||
      !Number.isFinite(c.cy) ||
      !Number.isFinite(c.width)
    ) {
      intensities[i] = 0
      extraWidths[i] = 0
      continue
    }
    const dx = c.cx - pointerX
    const dy = (c.cy - pointerY) * 1.45
    const dist = Math.hypot(dx, dy)
    if (dist >= radius) {
      intensities[i] = 0
      extraWidths[i] = 0
      continue
    }

    const normDist = dist / radius
    const bell = 0.5 * (1 + Math.cos(Math.PI * normDist))
    const intensity = Math.pow(bell, 1.55) * blend
    intensities[i] = intensity
    extraWidths[i] =
      (Math.max(0, c.width) * config.widthExpandRatio + config.minStrokeGainPx) *
      intensity
  }

  const tailStart = radius * 1.05
  const outerDecay = Math.max(1, config.outerDecayPx)

  for (let i = 0; i < count; i += 1) {
    const c = chars[i]
    const target = outTargets[i]
    const intensity = intensities[i]

    if (!Number.isFinite(c.cx) || !Number.isFinite(c.cy)) {
      target.tx = 0
      target.ty = 0
      target.wght = config.restWeight
      target.wdth = config.restWidth
      target.opsz = config.opsz
      target.intensity = 0
      continue
    }

    target.wght = config.restWeight + (config.activeWeight - config.restWeight) * intensity
    target.wdth = config.restWidth + (config.activeWidth - config.restWidth) * intensity
    target.ty = config.liftYPx * intensity
    target.opsz = config.opsz
    target.intensity = intensity

    const dxSelf = c.cx - pointerX
    const dir = smoothSideSign(dxSelf, c.width)
    const distX = Math.abs(dxSelf)

    let tx = 0
    if (Math.abs(dir) > 1e-4) {
      let expansionPush = 0.5 * extraWidths[i]

      for (let j = 0; j < count; j += 1) {
        if (j === i || extraWidths[j] <= 0.001) continue
        const other = chars[j]
        if (Math.abs(other.cy - c.cy) > config.lineTolerancePx) continue

        if (dxSelf > 0 && other.cx < c.cx) {
          const weight = fracRightOfPointer(other.cx, other.width, pointerX)
          expansionPush += extraWidths[j] * weight
        } else if (dxSelf < 0 && other.cx > c.cx) {
          const weight = 1 - fracRightOfPointer(other.cx, other.width, pointerX)
          expansionPush += extraWidths[j] * weight
        }
      }

      const tailT = clamp((distX - tailStart) / outerDecay, 0, 1)
      const tailFactor = 0.5 * (1 + Math.cos(Math.PI * tailT))
      const breathRamp = clamp(distX / (radius * 0.35), 0, 1)
      const breathPush = config.extraPushXPx * breathRamp * blend
      tx = dir * (expansionPush + breathPush) * tailFactor
    }

    target.tx = tx
  }
}

export function computePressureFrame(
  chars: readonly CharRestMetric[],
  pointerX: number,
  pointerY: number,
  hoverBlend: number,
  config: PressureTextConfig = PRESSURE_TEXT_CONFIG,
): PressureCharTarget[] {
  const count = chars.length
  if (count === 0) return []
  const targets = createPressureTargetArray(count, config)
  const scratch = createPressureScratch(count)
  computePressureTargetsInto(chars, pointerX, pointerY, hoverBlend, targets, scratch, config)
  return targets
}

export function stepPressureSprings(
  states: CharSpringState[],
  targets: readonly PressureCharTarget[],
  dtSec: number,
  config: PressureTextConfig = PRESSURE_TEXT_CONFIG,
): boolean {
  const count = Math.min(states.length, targets.length)
  if (count === 0) return true

  const clampedDt = clamp(dtSec, 0.001, 0.05)
  const substeps = clampedDt > 0.018 ? 2 : 1
  const subDt = clampedDt / substeps
  let settled = true

  for (let i = 0; i < count; i += 1) {
    const s = states[i]
    const t = targets[i]

    for (let step = 0; step < substeps; step += 1) {
      const ax = config.springStiffness * (t.tx - s.tx) - config.springDamping * s.vtx
      s.vtx += ax * subDt
      s.tx += s.vtx * subDt

      const ay = config.springStiffness * (t.ty - s.ty) - config.springDamping * s.vty
      s.vty += ay * subDt
      s.ty += s.vty * subDt

      const rate =
        t.intensity >= s.intensity ? config.morphAttackRate : config.morphReleaseRate
      const alpha = 1 - Math.exp(-subDt * rate)
      s.wght += (t.wght - s.wght) * alpha
      s.wdth += (t.wdth - s.wdth) * alpha
      s.intensity += (t.intensity - s.intensity) * alpha
      s.opsz = t.opsz
    }

    const posDone =
      Math.abs(t.tx - s.tx) < 0.025 &&
      Math.abs(s.vtx) < 0.15 &&
      Math.abs(t.ty - s.ty) < 0.025 &&
      Math.abs(s.vty) < 0.15
    const morphDone =
      Math.abs(t.wght - s.wght) < 0.5 &&
      Math.abs(t.wdth - s.wdth) < 0.05 &&
      Math.abs(t.intensity - s.intensity) < 0.002

    if (posDone && morphDone) {
      s.tx = t.tx
      s.vtx = 0
      s.ty = t.ty
      s.vty = 0
      s.wght = t.wght
      s.wdth = t.wdth
      s.intensity = t.intensity
    } else {
      settled = false
    }
  }

  return settled
}
