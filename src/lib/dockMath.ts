export const DOCK_CONFIG = {
  BASE: 50,
  GAP: 12,
  PAD: 14,
  HEIGHT: 74,
  MAGNIFY: 0.36,
  FALLOFF: 88,
  LIFT: 22,
  ENTRANCE_DURATION: 1.15,
} as const

export const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k

export const sm = (x: number) => {
  const c = cl(x)
  return c * c * c * (c * (c * 6 - 15) + 10)
}

export const seg = (t: number, a: number, b: number) => sm((t - a) / (b - a))

export const eio = (x: number) => {
  const c = cl(x)
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

export const bump = (t: number, a: number, b: number) =>
  Math.sin(Math.PI * cl((t - a) / (b - a)))

export const spr = (x: number, w = 9, z = 5) => {
  const c = cl(x)
  return 1 - Math.exp(-z * c) * Math.cos(w * c) * (1 - c * c)
}

export interface DockSlotFrame {
  scale: number
  width: number
  centerX: number
  translateX: number
  translateY: number
  opacity: number
  tiltY: number
  tiltX: number
  labelOpacity: number
  labelTranslateY: number
}

export interface DockLayoutFrame {
  dockWidth: number
  dockLeft: number
  dockOpacity: number
  specX: number
  specY: number
  slots: DockSlotFrame[]
}

export function computeDockLayoutFrame(params: {
  count: number
  pointerX: number
  pointerY?: number
  hoverBlend: number
  entranceTime: number
  clickBumps?: readonly number[]
  reducedMotion?: boolean
}): DockLayoutFrame {
  const {
    count,
    pointerX,
    pointerY = DOCK_CONFIG.HEIGHT / 2,
    hoverBlend,
    entranceTime,
    clickBumps = [],
    reducedMotion = false,
  } = params
  const { BASE, GAP, PAD, MAGNIFY, FALLOFF, LIFT } = DOCK_CONFIG

  const restWidth = count * BASE + Math.max(0, count - 1) * GAP
  const restDockWidth = restWidth + 2 * PAD
  const cx = restDockWidth / 2
  const x0 = cx - restWidth / 2

  const dk = reducedMotion ? 1 : seg(entranceTime, 0.02, 0.52)
  const dockOpacity = reducedMotion ? 1 : 0.4 + 0.6 * seg(entranceTime, 0, 0.25)

  const scales: number[] = []
  const widths: number[] = []
  for (let i = 0; i < count; i += 1) {
    const restCenter = x0 + i * (BASE + GAP) + BASE / 2
    const mag =
      hoverBlend > 0.001
        ? MAGNIFY * hoverBlend * Math.exp(-Math.pow((restCenter - pointerX) / FALLOFF, 2))
        : 0
    const s = 1 + mag
    scales.push(s)
    widths.push(BASE * s)
  }

  const totalIconsWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, count - 1) * GAP
  const dockWidth = lerp(DOCK_CONFIG.HEIGHT, totalIconsWidth + 2 * PAD, eio(dk))
  const dockLeft = cx - dockWidth / 2

  const slots: DockSlotFrame[] = []
  let x = cx - totalIconsWidth / 2

  for (let i = 0; i < count; i += 1) {
    const s = scales[i]
    const w = widths[i]
    const lift = (s - 1) * LIFT
    const ki = reducedMotion ? 1 : spr((entranceTime - 0.14 - i * 0.065) / 0.72, 9, 5.2)
    const press = 1 - 0.1 * cl(clickBumps[i] ?? 0)
    const cxi = x + w / 2

    const translateX = lerp(cx - BASE / 2, x + (w - BASE) / 2, eio(dk))
    const translateY = -lift + 16 * (1 - ki)
    const scale = Math.max(0.001, s * press * ki)
    const opacity = cl(ki * 1.4)

    const rel =
      cl((pointerX - cxi) / 76, -1, 1) *
      hoverBlend *
      Math.exp(-Math.pow((pointerX - cxi) / 140, 2))
    const tiltY = rel * 16
    const tiltX = -5 * Math.abs(rel)

    const labelOpacity =
      sm((Math.exp(-Math.pow((cxi - pointerX) / 48, 2)) - 0.35) / 0.5) * hoverBlend
    const labelTranslateY = -BASE * (s - 1) - lift - 8 * (1 - labelOpacity)

    slots.push({
      scale,
      width: w,
      centerX: cxi,
      translateX,
      translateY,
      opacity,
      tiltY,
      tiltX,
      labelOpacity,
      labelTranslateY,
    })

    x += w + GAP
  }

  return {
    dockWidth,
    dockLeft,
    dockOpacity,
    specX: pointerX - dockLeft,
    specY: cl(pointerY, -12, DOCK_CONFIG.HEIGHT + 12),
    slots,
  }
}
