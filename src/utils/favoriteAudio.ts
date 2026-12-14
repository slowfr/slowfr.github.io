import type { FavoriteSongEntry } from '../data/favoriteSongs.ts'
import { isValidSpotifyTrackId, resolvePreviewRequestUrl } from './spotifyPreview.ts'

export function isSafePlayableAudioUrl(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'blob:'
  } catch {
    return false
  }
}

export interface SongPreviewTarget {
  directUrl: string | null
  spotifyResolverUrl: string | null
  useSampleAudio: boolean
}

export function resolveSongPreviewTarget(
  song: Pick<FavoriteSongEntry, 'previewUrl' | 'spotifyTrackId' | 'isPlaceholder'>,
  hostname: string,
  configuredSpotifyEndpoint?: string | null,
): SongPreviewTarget {
  if (isSafePlayableAudioUrl(song.previewUrl)) {
    return {
      directUrl: song.previewUrl!.trim(),
      spotifyResolverUrl: null,
      useSampleAudio: false,
    }
  }

  if (song.spotifyTrackId && isValidSpotifyTrackId(song.spotifyTrackId)) {
    return {
      directUrl: null,
      spotifyResolverUrl: resolvePreviewRequestUrl(
        song.spotifyTrackId,
        hostname,
        configuredSpotifyEndpoint,
      ),
      useSampleAudio: false,
    }
  }

  return {
    directUrl: null,
    spotifyResolverUrl: null,
    useSampleAudio: Boolean(song.isPlaceholder),
  }
}

const SAMPLE_ROOT_FREQUENCIES = [146.83, 164.81, 130.81, 174.61] as const

export function buildAmbientPreviewWavBytes(
  slotIndex: number,
  durationSec = 6,
  sampleRate = 11025,
): Uint8Array {
  const safeDuration = Math.min(12, Math.max(2, Math.round(durationSec)))
  const totalSamples = safeDuration * sampleRate
  const dataSize = totalSamples * 2
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i))
    }
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeAscii(36, 'data')
  view.setUint32(40, dataSize, true)

  const root =
    SAMPLE_ROOT_FREQUENCIES[Math.abs(slotIndex) % SAMPLE_ROOT_FREQUENCIES.length] ?? 146.83
  const fifth = root * 1.498
  const octave = root * 2
  const fadeSamples = Math.floor(sampleRate * 0.45)

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate
    const fadeIn = i < fadeSamples ? i / fadeSamples : 1
    const fadeOut =
      i > totalSamples - fadeSamples ? (totalSamples - i) / fadeSamples : 1
    const envelope = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)))
    const pulse = 0.72 + 0.28 * Math.sin(Math.PI * 2 * 0.5 * t)
    const wave =
      0.52 * Math.sin(Math.PI * 2 * root * t) +
      0.3 * Math.sin(Math.PI * 2 * fifth * t) +
      0.18 * Math.sin(Math.PI * 2 * octave * t)
    const sample = Math.max(-1, Math.min(1, wave * envelope * pulse * 0.14))
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true)
  }

  return new Uint8Array(buffer)
}

export function createAmbientPreviewBlobUrl(slotIndex: number, durationSec = 6): string {
  const bytes = buildAmbientPreviewWavBytes(slotIndex, durationSec)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy.buffer], { type: 'audio/wav' })
  return URL.createObjectURL(blob)
}
