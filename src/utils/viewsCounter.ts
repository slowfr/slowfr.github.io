export const VIEWS_SESSION_KEY = 'vix2_view_recorded'
export const MAX_VALID_VIEWS = 1_000_000_000

export function parseSiteViewsCount(data: unknown): number | null {
  if (!data || typeof data !== 'object') return null
  const raw = (data as { count?: unknown }).count
  if (
    typeof raw !== 'number' ||
    !Number.isInteger(raw) ||
    raw < 0 ||
    raw > MAX_VALID_VIEWS
  ) {
    return null
  }
  return raw
}

export function formatViewsLabel(count: number | null): string {
  if (count === null || !Number.isFinite(count) || count < 0) {
    return '— views'
  }
  const safeCount = Math.floor(count)
  const formatted = new Intl.NumberFormat('en-US').format(safeCount)
  return `${formatted} ${safeCount === 1 ? 'view' : 'views'}`
}

export function hasRecordedViewInSession(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): boolean {
  if (!storage) return false
  try {
    return storage.getItem(VIEWS_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

export function markViewRecordedInSession(
  storage: Pick<Storage, 'setItem'> | null | undefined,
): void {
  if (!storage) return
  try {
    storage.setItem(VIEWS_SESSION_KEY, '1')
  } catch {
    // Ignore storage quota/privacy-mode errors
  }
}
