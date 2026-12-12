export interface ProjectedPoint {
  x: number
  y: number
  scale: number
}

export interface HeroRipple {
  x: number
  y: number
  age: number
  maxDist: number
}

export const HERO_CANVAS_CONFIG = {
  TAU: Math.PI * 2,
  REST_RGB: [39, 39, 42] as const,
  INK_RGB: [244, 244, 240] as const,
  ACCENT_RGB: [215, 25, 33] as const,
  RIPPLE_SPEED: 760,
  RIPPLE_START_RADIUS: 44,
  RIPPLE_WIDTH: 42,
  RIPPLE_HEIGHT: 56,
  CAM_Z: 900,
  FOCAL: 780,
  MAX_POINTER_LIFT: 120,
  MAX_DPR: 2,
  DELTA_CLAMP: 0.05,
  ROT_EASE_RATE: 8,
  OVERSCAN: 3.2,
  MAX_RIPPLES: 4,
} as const

export function computeDotSpacing(width: number, height: number): number {
  return Math.round(Math.min(46, Math.max(28, Math.min(width, height) / 26)))
}

export function computeLiftRadius(width: number, height: number): number {
  return Math.max(140, Math.min(width, height) * 0.24)
}

export function projectPoint(
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  cosX: number,
  sinX: number,
  cosY: number,
  sinY: number,
  focal: number = HERO_CANVAS_CONFIG.FOCAL,
  camZ: number = HERO_CANVAS_CONFIG.CAM_Z,
): ProjectedPoint {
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
}

export function computeMaxCornerDistance(
  clickX: number,
  clickY: number,
  width: number,
  height: number,
): number {
  return Math.max(
    Math.hypot(clickX, clickY),
    Math.hypot(width - clickX, clickY),
    Math.hypot(clickX, height - clickY),
    Math.hypot(width - clickX, height - clickY),
  )
}

export function computeRippleImpulse(
  restX: number,
  restY: number,
  ripples: readonly HeroRipple[],
): number {
  let impulse = 0
  for (let i = 0; i < ripples.length; i += 1) {
    const ripple = ripples[i]
    const radius =
      ripple.age * HERO_CANVAS_CONFIG.RIPPLE_SPEED +
      HERO_CANVAS_CONFIG.RIPPLE_START_RADIUS
    const distance = Math.hypot(restX - ripple.x, restY - ripple.y) - radius
    const envelope = Math.exp(
      -(distance * distance) /
        (2 * HERO_CANVAS_CONFIG.RIPPLE_WIDTH * HERO_CANVAS_CONFIG.RIPPLE_WIDTH),
    )
    const reach = Math.max(1, ripple.maxDist)
    const decay = 1 - Math.min(1, radius / reach) * 0.72
    impulse += envelope * decay
  }
  return impulse
}

export function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const clamped = Math.min(1, Math.max(0, t))
  return [
    Math.round(a[0] + (b[0] - a[0]) * clamped),
    Math.round(a[1] + (b[1] - a[1]) * clamped),
    Math.round(a[2] + (b[2] - a[2]) * clamped),
  ]
}

export interface CodingNodeSeed {
  x: number
  y: number
  heat: number
}

export function seedCodingNodes(width: number, height: number): CodingNodeSeed[] {
  const count = Math.max(18, Math.min(40, Math.round((width * height) / 9000)))
  const nodes: CodingNodeSeed[] = []
  const cx = width / 2
  const cy = height / 2
  const rx = width * 0.44
  const ry = height * 0.42

  for (let i = 0; i < count; i += 1) {
    const angle = i * 2.399963
    const radius = Math.sqrt((i + 0.5) / count)
    nodes.push({
      x: cx + Math.cos(angle) * radius * rx,
      y: cy + Math.sin(angle) * radius * ry,
      heat: 0,
    })
  }

  return nodes
}

export function computeMusicBarLevel(
  px: number,
  pointerX: number,
  pointerY: number,
  pulse: number,
  pulseX: number,
  pointerActive: boolean = true,
  time: number = 0,
): number {
  const contour =
    0.25 +
    0.05 * Math.sin(px * 4.0 - time * 1.6) +
    0.03 * Math.cos(px * 7.2 + time * 1.1)
  const near = pointerActive
    ? Math.exp(-((px - pointerX) * (px - pointerX)) / 0.028)
    : 0
  const ringRadius = (1 - Math.min(1, Math.max(0, pulse))) * 1.35
  const ringDelta = Math.abs(px - pulseX) - ringRadius
  const hit = pulse * Math.exp(-(ringDelta * ringDelta) / 0.045)
  return Math.min(1, contour + near * 0.62 * (0.35 + pointerY * 0.65) + hit * 0.55)
}

export interface MagneticSceneSnapParams {
  scrollY: number
  start: number
  end: number
  viewportHeight: number
  sceneCount: number
  holdDuration: number
  tolerance?: number
}

export function computeMagneticSceneSnapTarget({
  scrollY,
  start,
  end,
  viewportHeight,
  sceneCount,
  holdDuration,
  tolerance = 1.5,
}: MagneticSceneSnapParams): number | null {
  if (sceneCount <= 1 || end <= start || viewportHeight <= 0) return null

  const entryLead = Math.min(start, viewportHeight * 0.42)
  const slices = sceneCount - 1
  const total = slices + holdDuration
  const lastSceneY = start + (end - start) * (slices / total)
  const exitThreshold = lastSceneY + (end - lastSceneY) * 0.6

  if (scrollY < start - entryLead || scrollY > exitThreshold) {
    return null
  }

  let nearestY = start
  let minDistance = Infinity
  for (let i = 0; i < sceneCount; i += 1) {
    const anchorY = start + (end - start) * (i / total)
    const dist = Math.abs(scrollY - anchorY)
    if (dist < minDistance) {
      minDistance = dist
      nearestY = anchorY
    }
  }

  if (minDistance <= tolerance) return null
  return Math.round(nearestY)
}

export interface TouchDirectionalSceneSnapParams extends MagneticSceneSnapParams {
  gestureStartScrollY: number
}

export function computeTouchDirectionalSceneSnapTarget({
  scrollY,
  gestureStartScrollY,
  start,
  end,
  viewportHeight,
  sceneCount,
  holdDuration,
  tolerance = 2,
}: TouchDirectionalSceneSnapParams): number | null {
  if (
    sceneCount <= 1 ||
    end <= start ||
    viewportHeight <= 0 ||
    !Number.isFinite(scrollY) ||
    !Number.isFinite(gestureStartScrollY)
  ) {
    return null
  }

  const entryLead = Math.min(start, viewportHeight * 0.42)
  const slices = sceneCount - 1
  const total = slices + holdDuration
  const span = end - start
  const anchorStep = span / total
  const anchors: number[] = []
  for (let i = 0; i < sceneCount; i += 1) {
    anchors.push(start + span * (i / total))
  }

  const lastSceneY = anchors[slices]
  const exitThreshold = lastSceneY + (end - lastSceneY) * 0.55

  if (scrollY < start - entryLead || scrollY > exitThreshold) {
    return null
  }

  const nearestIndexFor = (y: number): number => {
    let bestIdx = 0
    let bestDist = Infinity
    for (let i = 0; i < anchors.length; i += 1) {
      const d = Math.abs(y - anchors[i])
      if (d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    }
    return bestIdx
  }

  const startIdx = nearestIndexFor(gestureStartScrollY)
  const currentNearestIdx = nearestIndexFor(scrollY)
  const delta = scrollY - gestureStartScrollY
  const escapeThreshold = Math.max(44, viewportHeight * 0.06)

  // Allow free exit upward out of the first scene back to the hero.
  if (
    gestureStartScrollY <= anchors[0] + anchorStep * 0.25 &&
    delta <= -escapeThreshold &&
    scrollY < anchors[0] + 12
  ) {
    return null
  }

  // Allow free exit downward past the last scene into the gallery.
  if (
    gestureStartScrollY >= lastSceneY - anchorStep * 0.25 &&
    delta >= escapeThreshold &&
    scrollY > lastSceneY - 12
  ) {
    return null
  }

  let targetY: number

  if (gestureStartScrollY < start - entryLead) {
    // Entering ScrollScenes from the hero: settle cleanly onto scene 0 unless intentionally scrolled deeper.
    const targetIdx =
      scrollY <= anchors[0] + anchorStep * 0.85
        ? 0
        : scrollY <= anchors[0] + anchorStep * 1.65
          ? Math.min(slices, 1)
          : currentNearestIdx
    targetY = anchors[targetIdx]
  } else if (gestureStartScrollY > exitThreshold) {
    // Returning upward from #photos: settle onto the final scene unless scrolled much higher.
    const targetIdx =
      scrollY >= lastSceneY - anchorStep * 0.85
        ? slices
        : scrollY >= lastSceneY - anchorStep * 1.65
          ? Math.max(0, slices - 1)
          : currentNearestIdx
    targetY = anchors[targetIdx]
  } else {
    const stepTrigger = Math.min(72, Math.max(32, anchorStep * 0.055))
    if (Math.abs(delta) < stepTrigger) {
      targetY = anchors[currentNearestIdx]
    } else if (delta > 0) {
      const singleStepIdx = Math.min(slices, startIdx + 1)
      const targetIdx =
        scrollY <= anchors[startIdx] + anchorStep * 1.65
          ? singleStepIdx
          : currentNearestIdx
      targetY = anchors[targetIdx]
    } else {
      const singleStepIdx = Math.max(0, startIdx - 1)
      const targetIdx =
        scrollY >= anchors[startIdx] - anchorStep * 1.65
          ? singleStepIdx
          : currentNearestIdx
      targetY = anchors[targetIdx]
    }
  }

  const rounded = Math.round(targetY)
  if (Math.abs(scrollY - rounded) <= tolerance) return null
  return rounded
}



