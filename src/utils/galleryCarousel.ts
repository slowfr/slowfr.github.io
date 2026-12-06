export function wrapGalleryIndex(index: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  const count = Math.floor(total)
  if (count <= 0) return 0
  const normalized = Math.trunc(index) % count
  const wrapped = normalized < 0 ? normalized + count : normalized
  return wrapped === 0 ? 0 : wrapped
}

export function stepGalleryIndex(
  current: number,
  delta: number,
  total: number,
): number {
  if (!Number.isFinite(total) || total <= 0) return 0
  const safeCurrent = wrapGalleryIndex(current, total)
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0
  return wrapGalleryIndex(safeCurrent + safeDelta, total)
}

export function formatPhotoCounter(index: number, total: number): string {
  if (!Number.isFinite(total) || total <= 0) return '00 / 00'
  const count = Math.floor(total)
  const displayIndex = wrapGalleryIndex(index, count) + 1
  const padWidth = Math.max(2, String(count).length)
  return `${String(displayIndex).padStart(padWidth, '0')} / ${String(count).padStart(padWidth, '0')}`
}

export function resolveCarouselAdjacentIndices(
  current: number,
  total: number,
): { prev: number; next: number } {
  return {
    prev: stepGalleryIndex(current, -1, total),
    next: stepGalleryIndex(current, 1, total),
  }
}

export function computeSwipeNavigationDelta(
  deltaX: number,
  thresholdPx = 42,
): -1 | 0 | 1 {
  if (!Number.isFinite(deltaX) || !Number.isFinite(thresholdPx) || thresholdPx <= 0) {
    return 0
  }
  if (deltaX <= -thresholdPx) return 1
  if (deltaX >= thresholdPx) return -1
  return 0
}
