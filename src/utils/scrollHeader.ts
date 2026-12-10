export const SCENE_IDS = ['tech', 'gaming', 'music', 'photography'] as const
export type SceneId = (typeof SCENE_IDS)[number]

export const SCENE_HOLD_DURATION = 0.65

export type StickyHeaderLabel = 'slowframes' | SceneId | 'photos'

export interface StickyHeaderScrollParams {
  scrollY: number
  viewportHeight: number
  scenesStart: number | null
  scenesEnd: number | null
  photosTop: number | null
  reducedMotion: boolean
  stackedSceneTops?: readonly { id: SceneId; top: number }[]
}

export function resolveStickyHeaderLabel({
  scrollY,
  viewportHeight,
  scenesStart,
  scenesEnd,
  photosTop,
  reducedMotion,
  stackedSceneTops = [],
}: StickyHeaderScrollParams): StickyHeaderLabel {
  const triggerLine = scrollY + Math.max(0, viewportHeight) * 0.42

  if (photosTop !== null && triggerLine >= photosTop) {
    return 'photos'
  }

  if (reducedMotion && stackedSceneTops.length > 0) {
    let matched: StickyHeaderLabel = 'slowframes'
    for (const entry of stackedSceneTops) {
      if (triggerLine >= entry.top) {
        matched = entry.id
      }
    }
    return matched
  }

  if (
    scenesStart !== null &&
    scenesEnd !== null &&
    scenesEnd > scenesStart &&
    viewportHeight > 0
  ) {
    const entryLead = Math.min(scenesStart, viewportHeight * 0.42)
    if (scrollY < scenesStart - entryLead) {
      return 'slowframes'
    }

    if (scrollY <= scenesEnd) {
      const slices = SCENE_IDS.length - 1
      const total = slices + SCENE_HOLD_DURATION
      const progress = Math.min(
        1,
        Math.max(0, (scrollY - scenesStart) / (scenesEnd - scenesStart)),
      )
      const index = Math.min(slices, Math.floor(progress * total + 0.42))
      return SCENE_IDS[index] ?? 'tech'
    }

    return SCENE_IDS[SCENE_IDS.length - 1]
  }

  return 'slowframes'
}

export interface MagneticBoxRect {
  left: number
  top: number
  width: number
  height: number
}

export interface MagneticOffset {
  x: number
  y: number
}

export function computeMagneticOffset(
  pointerX: number,
  pointerY: number,
  rect: MagneticBoxRect,
  maxShiftX = 8,
  maxShiftY = 4,
): MagneticOffset {
  if (
    !Number.isFinite(pointerX) ||
    !Number.isFinite(pointerY) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return { x: 0, y: 0 }
  }

  const halfW = rect.width / 2
  const halfH = rect.height / 2
  const normX = Math.max(-1, Math.min(1, (pointerX - (rect.left + halfW)) / halfW))
  const normY = Math.max(-1, Math.min(1, (pointerY - (rect.top + halfH)) / halfH))

  return {
    x: Math.round(normX * maxShiftX * 100) / 100,
    y: Math.round(normY * maxShiftY * 100) / 100,
  }
}

export function resolveStickyHeaderHref(label: StickyHeaderLabel): string {
  if (label === 'photos') return '#photos'
  if (label === 'slowframes') return '#'
  return '#scenes'
}

