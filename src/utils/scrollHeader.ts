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
