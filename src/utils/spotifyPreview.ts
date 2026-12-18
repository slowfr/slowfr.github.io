import { formatTrackDuration } from './lanyard.ts'

export type PreviewPlaybackState =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'unavailable'

export interface SpotifyPreviewResolution {
  previewUrl: string | null
  source: 'spotify' | null
}

export function shouldUseLocalPreviewApi(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase()
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '[::1]' ||
    normalized === '0.0.0.0' ||
    normalized.endsWith('.localhost')
  )
}

export function isValidSpotifyTrackId(trackId: string): boolean {
  return /^[A-Za-z0-9]{10,40}$/.test(trackId)
}

function normalizeSafeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  const unescaped = raw
    .replace(/\\u002F/gi, '/')
    .replace(/\\\//g, '/')
    .trim()
  try {
    const url = new URL(unescaped)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

export function normalizeConfiguredPreviewEndpoint(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return null
    }
    parsed.search = ''
    parsed.hash = ''
    return parsed.toString()
  } catch {
    return null
  }
}

export function resolvePreviewRequestUrl(
  trackId: string,
  hostname: string,
  configuredEndpoint?: string | null,
): string | null {
  if (!isValidSpotifyTrackId(trackId)) return null

  const externalBase = normalizeConfiguredPreviewEndpoint(configuredEndpoint)
  const params = new URLSearchParams({ trackId })

  if (externalBase) {
    return `${externalBase}?${params.toString()}`
  }

  if (shouldUseLocalPreviewApi(hostname)) {
    return `/api/spotify-preview?${params.toString()}`
  }

  return null
}

export function extractSpotifyEmbedPreviewUrl(html: string): string | null {
  if (!html) return null

  const jsonMatch = html.match(
    /"audioPreview"\s*:\s*\{\s*"url"\s*:\s*"(https:[^"]+)"/,
  )
  if (jsonMatch?.[1]) {
    const safeUrl = normalizeSafeHttpsUrl(jsonMatch[1])
    if (safeUrl) return safeUrl
  }

  const cdnMatch = html.match(
    /https:\/\/p\.scdn\.co\/mp3-preview\/[A-Za-z0-9_-]+(?:\?[^"'\\\s<]+)?/,
  )
  if (cdnMatch?.[0]) {
    const safeUrl = normalizeSafeHttpsUrl(cdnMatch[0])
    if (safeUrl) return safeUrl
  }

  return null
}

export interface AudioPreviewProgressState {
  elapsedLabel: string
  durationLabel: string
  progressRatio: number
}

export function calculateAudioPreviewProgress(
  currentTimeSec: number,
  durationSec: number,
): AudioPreviewProgressState {
  const safeDuration =
    Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 30
  const clampedElapsed =
    Number.isFinite(currentTimeSec) && currentTimeSec > 0
      ? Math.min(safeDuration, currentTimeSec)
      : 0

  return {
    elapsedLabel: formatTrackDuration(clampedElapsed),
    durationLabel: formatTrackDuration(safeDuration),
    progressRatio: Math.min(1, Math.max(0, clampedElapsed / safeDuration)),
  }
}

export interface PreloadedAudioPreviewDisplay extends AudioPreviewProgressState {
  isDurationLoaded: boolean
}

export function resolvePreloadedPreviewDisplay(
  currentTimeSec: number,
  loadedDurationSec: number | null | undefined,
): PreloadedAudioPreviewDisplay {
  if (
    typeof loadedDurationSec === 'number' &&
    Number.isFinite(loadedDurationSec) &&
    loadedDurationSec > 0
  ) {
    return {
      ...calculateAudioPreviewProgress(currentTimeSec, loadedDurationSec),
      isDurationLoaded: true,
    }
  }

  const clampedElapsed =
    Number.isFinite(currentTimeSec) && currentTimeSec > 0 ? currentTimeSec : 0
  return {
    elapsedLabel: formatTrackDuration(clampedElapsed),
    durationLabel: '--:--',
    progressRatio: 0,
    isDurationLoaded: false,
  }
}

export const DEFAULT_PREVIEW_VOLUME = 0.5

export function clampPreviewVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PREVIEW_VOLUME
  const clamped = Math.min(1, Math.max(0, value))
  return Math.round(clamped * 100) / 100
}

export function computeVerticalSliderVolume(
  clientY: number,
  trackTop: number,
  trackHeight: number,
): number {
  if (!Number.isFinite(clientY) || !Number.isFinite(trackTop) || !Number.isFinite(trackHeight) || trackHeight <= 0) {
    return DEFAULT_PREVIEW_VOLUME
  }
  const ratioFromTop = (clientY - trackTop) / trackHeight
  return clampPreviewVolume(1 - ratioFromTop)
}

export const VISUALIZER_BAR_COUNT = 32
export const VISUALIZER_MIN_LEVEL = 0.14

export function computeVisualizerBars(
  frequencyBins: ArrayLike<number>,
  barCount = VISUALIZER_BAR_COUNT,
  previousLevels?: readonly number[],
  smoothing = 0.58,
): number[] {
  const safeCount = Math.max(1, Math.floor(barCount))
  const totalBins = frequencyBins.length
  const levels = new Array<number>(safeCount)

  if (totalBins === 0) {
    for (let i = 0; i < safeCount; i += 1) {
      levels[i] = VISUALIZER_MIN_LEVEL
    }
    return levels
  }

  const usableStart = totalBins > 4 ? 1 : 0
  const usableEnd = Math.max(usableStart + 1, Math.floor(totalBins * 0.82))
  const usableSpan = usableEnd - usableStart

  for (let i = 0; i < safeCount; i += 1) {
    const startRatio = i / safeCount
    const endRatio = (i + 1) / safeCount
    const binStart = Math.min(
      usableEnd - 1,
      usableStart + Math.floor(Math.pow(startRatio, 1.35) * usableSpan),
    )
    const binEnd = Math.max(
      binStart + 1,
      Math.min(
        usableEnd,
        usableStart + Math.ceil(Math.pow(endRatio, 1.35) * usableSpan),
      ),
    )

    let peak = 0
    let sum = 0
    let count = 0
    for (let b = binStart; b < binEnd; b += 1) {
      const raw = frequencyBins[b] ?? 0
      const value = Number.isFinite(raw) ? Math.min(255, Math.max(0, raw)) : 0
      if (value > peak) peak = value
      sum += value
      count += 1
    }

    const blended = count > 0 ? (sum / count) * 0.5 + peak * 0.5 : 0
    // Attenuate dense sub-bass slightly so lows don't pin every left bar at 100%
    const contour = 0.74 + 0.26 * Math.sin((i / Math.max(1, safeCount - 1)) * Math.PI)
    const normalized = Math.pow(blended / 255, 1.35) * contour
    const target = Math.min(
      1,
      Math.max(
        VISUALIZER_MIN_LEVEL,
        VISUALIZER_MIN_LEVEL + normalized * (1 - VISUALIZER_MIN_LEVEL),
      ),
    )

    const prev = previousLevels?.[i]
    const smoothed =
      typeof prev === 'number' && Number.isFinite(prev)
        ? prev * smoothing + target * (1 - smoothing)
        : target

    levels[i] = Math.round(Math.min(1, Math.max(VISUALIZER_MIN_LEVEL, smoothed)) * 1000) / 1000
  }

  return levels
}

export function decayVisualizerBars(
  previousLevels: readonly number[],
  barCount = VISUALIZER_BAR_COUNT,
  factor = 0.72,
): number[] {
  const safeCount = Math.max(1, Math.floor(barCount))
  const next = new Array<number>(safeCount)
  for (let i = 0; i < safeCount; i += 1) {
    const prev = previousLevels[i] ?? VISUALIZER_MIN_LEVEL
    const decayed =
      VISUALIZER_MIN_LEVEL + Math.max(0, prev - VISUALIZER_MIN_LEVEL) * factor
    next[i] =
      decayed - VISUALIZER_MIN_LEVEL < 0.008
        ? VISUALIZER_MIN_LEVEL
        : Math.round(decayed * 1000) / 1000
  }
  return next
}
