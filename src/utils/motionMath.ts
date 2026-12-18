export const SCROLL_VELOCITY_CONFIG = {
  maxAbs: 28,
  maxSkewDeg: 5.5,
  maxTrackingEm: 0.045,
  dampLambda: 10,
  settleEpsilon: 0.04,
} as const

export const SCENE_VELOCITY_CONFIG = {
  giantMaxSkewDeg: 5.5,
  giantMaxScaleX: 0.04,
  headingMaxSkewDeg: 4.0,
  headingMaxScaleX: 0.03,
  sectionHeadingMaxSkewDeg: 3.8,
  scrub: 0.34,
  outGiantCharStagger: 0.016,
  inGiantCharStagger: 0.019,
  outHeadingCharStagger: 0.018,
  inHeadingCharStagger: 0.021,
} as const

export const MARQUEE_MOTION = {
  baseSpeedPx: 44,
  velocityBoostPx: 18,
} as const

export const MOTION_EASE = {
  out: 'power3.out',
  overshoot: 'back.out(1.35)',
  in: 'power2.in',
  inOut: 'power2.inOut',
  calm: 'power2.out',
  scrub: 'none',
} as const

export const MOTION_DURATION = {
  instant: 0.16,
  fast: 0.34,
  base: 0.65,
  reveal: 0.78,
  scene: 0.9,
} as const

export const MOTION_STAGGER = {
  chars: 0.028,
  words: 0.048,
  lines: 0.08,
  cards: 0.085,
} as const

export const PHOTO_GALLERY_MOTION = {
  revealClipStart: 'inset(12% 0% 8% 0%)',
  revealClipEnd: 'inset(0% 0% 0% 0%)',
  slideClipStart: 'inset(0% 3% 0% 3%)',
  revealOffsetY: 28,
  parallaxEvenPercent: 2.5,
  parallaxOddPercent: 5.5,
  innerScaleStart: 1.045,
} as const

export const SPLIT_MASK_DESCENDER_PADDING = {
  top: '0.1em',
  bottom: '0.25em',
  marginTop: '-0.1em',
  marginBottom: '-0.25em',
} as const

export const MASKED_CHAR_TRAVEL = {
  sectionEnterYPercent: 140,
  sceneGiantEnterYPercent: 142,
  sceneGiantExitYPercent: -145,
  sceneHeadingEnterYPercent: 138,
  sceneHeadingExitYPercent: -142,
} as const

export function clampScrollVelocity(
  rawVelocity: number,
  maxAbs: number = SCROLL_VELOCITY_CONFIG.maxAbs,
): number {
  if (!Number.isFinite(rawVelocity) || !Number.isFinite(maxAbs) || maxAbs <= 0) {
    return 0
  }
  return Math.max(-maxAbs, Math.min(maxAbs, rawVelocity))
}

export function dampScrollVelocity(
  current: number,
  target: number,
  dtSeconds: number,
  lambda: number = SCROLL_VELOCITY_CONFIG.dampLambda,
): number {
  const safeCurrent = Number.isFinite(current) ? current : 0
  const safeTarget = Number.isFinite(target) ? target : 0
  const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dtSeconds) ? dtSeconds : 0))
  const factor = 1 - Math.exp(-Math.max(0.1, lambda) * safeDt)
  const next = safeCurrent + (safeTarget - safeCurrent) * factor
  return Math.abs(next) < 0.001 && safeTarget === 0 ? 0 : next
}

export function computeVelocitySkewDeg(
  velocity: number,
  maxSkewDeg: number = SCROLL_VELOCITY_CONFIG.maxSkewDeg,
  maxAbs: number = SCROLL_VELOCITY_CONFIG.maxAbs,
): number {
  const clamped = clampScrollVelocity(velocity, maxAbs)
  return (clamped / maxAbs) * maxSkewDeg
}

export function computeVelocityTrackingEm(
  velocity: number,
  maxTrackingEm: number = SCROLL_VELOCITY_CONFIG.maxTrackingEm,
  maxAbs: number = SCROLL_VELOCITY_CONFIG.maxAbs,
): number {
  const clamped = Math.abs(clampScrollVelocity(velocity, maxAbs))
  return (clamped / maxAbs) * maxTrackingEm
}

export function computeVelocityScaleX(
  velocity: number,
  maxScaleDelta: number = SCENE_VELOCITY_CONFIG.giantMaxScaleX,
  maxAbs: number = SCROLL_VELOCITY_CONFIG.maxAbs,
): number {
  const clamped = Math.abs(clampScrollVelocity(velocity, maxAbs))
  const safeDelta = Number.isFinite(maxScaleDelta) && maxScaleDelta >= 0 ? maxScaleDelta : 0
  return 1 + (clamped / maxAbs) * safeDelta
}
