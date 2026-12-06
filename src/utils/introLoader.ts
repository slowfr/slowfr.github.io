export const CUTSCENE_LINES: readonly string[] = [
  'this website looks better in a desktop environment',
  'best experienced on desktop, still works fine here though',
  'loading the dot matrix and a few too many gradients',
  'built with custom pcs, late nights, and ai prompts',
  'checking the sky in constanta before letting you in',
  'warming up the pixels. click anywhere to skip',
]

export function pickCutsceneLine(
  lines: readonly string[] = CUTSCENE_LINES,
  randomValue: number = Math.random(),
): string {
  if (lines.length === 0) return ''
  const clamped = Number.isFinite(randomValue)
    ? Math.min(0.999999, Math.max(0, randomValue))
    : 0
  return lines[Math.floor(clamped * lines.length)] ?? lines[0]
}

export interface WordmarkRect {
  left: number
  top: number
  width: number
  height: number
}

export interface WordmarkMorphTransform {
  dx: number
  dy: number
  scale: number
}

export function computeWordmarkMorphTransform(
  fromRect: WordmarkRect,
  toRect: WordmarkRect,
): WordmarkMorphTransform {
  const fromW = Number.isFinite(fromRect.width) && fromRect.width > 0 ? fromRect.width : 1
  const toW = Number.isFinite(toRect.width) && toRect.width > 0 ? toRect.width : 1
  const fromCx = fromRect.left + fromW / 2
  const fromCy = fromRect.top + fromRect.height / 2
  const toCx = toRect.left + toW / 2
  const toCy = toRect.top + toRect.height / 2

  return {
    dx: toCx - fromCx,
    dy: toCy - fromCy,
    scale: Math.max(0.05, Math.min(12, toW / fromW)),
  }
}
