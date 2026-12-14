export interface SquirclePathOptions {
  width: number
  height: number
  cornerExtent: number
  exponent?: number
  inset?: number
  stepsPerCorner?: number
}

export interface SquirclePoint {
  x: number
  y: number
}

export const DEFAULT_SQUIRCLE_EXPONENT = 3.8

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Evaluates a point along a Lamé superellipse quadrant |u|^n + |v|^n = 1.
 * Because n > 2 (default 3.8), curvature at the axis endpoints (theta = 0, pi/2)
 * is 0, giving a continuous curvature join into straight edges without circular kinks.
 */
export function sampleSquircleCorners(
  options: SquirclePathOptions,
): SquirclePoint[] {
  const {
    width,
    height,
    cornerExtent,
    exponent = DEFAULT_SQUIRCLE_EXPONENT,
    inset = 0,
    stepsPerCorner = 14,
  } = options

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= inset * 2 ||
    height <= inset * 2
  ) {
    return []
  }

  const safeExponent =
    Number.isFinite(exponent) && exponent > 2 ? exponent : DEFAULT_SQUIRCLE_EXPONENT
  const power = 2 / safeExponent
  const steps = Math.max(4, Math.min(32, Math.floor(stepsPerCorner)))

  const x0 = inset
  const y0 = inset
  const x1 = width - inset
  const y1 = height - inset
  const innerW = x1 - x0
  const innerH = y1 - y0
  const rawExtent = Number.isFinite(cornerExtent) ? cornerExtent - inset : 0
  const reach = Math.max(0, Math.min(rawExtent, innerW / 2, innerH / 2))

  if (reach <= 0.25) {
    return [
      { x: roundCoord(x0), y: roundCoord(y0) },
      { x: roundCoord(x1), y: roundCoord(y0) },
      { x: roundCoord(x1), y: roundCoord(y1) },
      { x: roundCoord(x0), y: roundCoord(y1) },
    ]
  }

  const points: SquirclePoint[] = []

  // Top-right corner: (x1 - reach, y0) -> (x1, y0 + reach)
  const trCx = x1 - reach
  const trCy = y0 + reach
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * (Math.PI / 2)
    const u = Math.pow(Math.sin(theta), power)
    const v = Math.pow(Math.cos(theta), power)
    points.push({
      x: roundCoord(trCx + reach * u),
      y: roundCoord(trCy - reach * v),
    })
  }

  // Bottom-right corner: (x1, y1 - reach) -> (x1 - reach, y1)
  const brCx = x1 - reach
  const brCy = y1 - reach
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * (Math.PI / 2)
    const u = Math.pow(Math.cos(theta), power)
    const v = Math.pow(Math.sin(theta), power)
    points.push({
      x: roundCoord(brCx + reach * u),
      y: roundCoord(brCy + reach * v),
    })
  }

  // Bottom-left corner: (x0 + reach, y1) -> (x0, y1 - reach)
  const blCx = x0 + reach
  const blCy = y1 - reach
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * (Math.PI / 2)
    const u = Math.pow(Math.sin(theta), power)
    const v = Math.pow(Math.cos(theta), power)
    points.push({
      x: roundCoord(blCx - reach * u),
      y: roundCoord(blCy + reach * v),
    })
  }

  // Top-left corner: (x0, y0 + reach) -> (x0 + reach, y0)
  const tlCx = x0 + reach
  const tlCy = y0 + reach
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * (Math.PI / 2)
    const u = Math.pow(Math.cos(theta), power)
    const v = Math.pow(Math.sin(theta), power)
    points.push({
      x: roundCoord(tlCx - reach * u),
      y: roundCoord(tlCy - reach * v),
    })
  }

  return points
}

export function buildSquircleSvgPath(options: SquirclePathOptions): string {
  const points = sampleSquircleCorners(options)
  if (points.length === 0) return ''

  const [first, ...rest] = points
  let d = `M ${first.x} ${first.y}`
  for (const pt of rest) {
    d += ` L ${pt.x} ${pt.y}`
  }
  return `${d} Z`
}
