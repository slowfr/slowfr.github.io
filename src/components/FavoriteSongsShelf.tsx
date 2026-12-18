import {
  ArrowUpRight,
  Loader2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { FAVORITE_SONGS, type FavoriteSongEntry } from '../data/favoriteSongs'
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_STAGGER,
  useRevealOnScroll,
} from '../lib/motion'
import { KineticSectionHeading } from './KineticSectionHeading'
import {
  buildPlaceholderCoverDataUri,
  buildSongCardTheme,
  computeHorizontalSliderRatio,
  computeScrubTargetTimeSec,
  extractPaletteFromRgbaPixels,
  getFallbackAlbumPalette,
  splitPodiumAndRestSongs,
  type AlbumColorPalette,
} from '../utils/albumPalette'
import {
  createAmbientPreviewBlobUrl,
  resolveSongPreviewTarget,
} from '../utils/favoriteAudio'
import {
  clampPreviewVolume,
  DEFAULT_PREVIEW_VOLUME,
  resolvePreloadedPreviewDisplay,
  resolvePreviewRequestUrl,
  type PreloadedAudioPreviewDisplay,
  type PreviewPlaybackState,
  type SpotifyPreviewResolution,
} from '../utils/spotifyPreview'
import { SquircleFrame } from './SquircleFrame'

function samplePaletteFromImageElement(
  img: HTMLImageElement,
  fallbackIndex: number,
): AlbumColorPalette | null {
  if (typeof document === 'undefined') return null
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return null
  }
  const canvas = document.createElement('canvas')
  canvas.width = 24
  canvas.height = 24
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, 24, 24)
  try {
    const data = ctx.getImageData(0, 0, 24, 24).data
    return extractPaletteFromRgbaPixels(data, fallbackIndex)
  } catch {
    return null
  }
}

export function FavoriteSongsShelf() {
  const [activeSongId, setActiveSongId] = useState<string | null>(null)
  const [playbackState, setPlaybackState] =
    useState<PreviewPlaybackState>('idle')
  const [elapsedById, setElapsedById] = useState<Record<string, number>>({})
  const [durationById, setDurationById] = useState<Record<string, number>>({})
  const [volume, setVolume] = useState<number>(DEFAULT_PREVIEW_VOLUME)
  const [muted, setMuted] = useState<boolean>(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [palettesById, setPalettesById] = useState<
    Record<string, AlbumColorPalette>
  >({})
  const [brokenCoverIds, setBrokenCoverIds] = useState<Record<string, true>>({})

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const blobUrlRef = useRef<string | null>(null)
  const requestGenRef = useRef<number>(0)
  const activeSongIdRef = useRef<string | null>(null)
  const pendingSeekSecRef = useRef<number>(0)
  const lastPositiveVolumeRef = useRef<number>(DEFAULT_PREVIEW_VOLUME)
  const resolvedPreviewUrlByIdRef = useRef<Record<string, string>>({})
  const podiumRef = useRef<HTMLDivElement>(null)
  const podiumFirstRef = useRef<HTMLDivElement>(null)
  const podiumSecondRef = useRef<HTMLDivElement>(null)
  const podiumThirdRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const rowWrapperRefs = useRef<Array<HTMLDivElement | null>>([])

  useRevealOnScroll({
    triggerRef: podiumRef,
    getItems: ({ isCoarse }) =>
      isCoarse
        ? [
            {
              target: [
                podiumFirstRef.current,
                podiumSecondRef.current,
                podiumThirdRef.current,
              ],
              from: { y: 26, opacity: 0 },
              duration: 0.55,
              ease: MOTION_EASE.out,
              stagger: 0.07,
              at: 0,
            },
          ]
        : [
            {
              target: podiumSecondRef.current,
              from: { x: -40, y: 50, opacity: 0 },
              duration: MOTION_DURATION.base,
              ease: MOTION_EASE.out,
              at: 0,
            },
            {
              target: podiumThirdRef.current,
              from: { x: 40, y: 50, opacity: 0 },
              duration: MOTION_DURATION.base,
              ease: MOTION_EASE.out,
              at: 0.08,
            },
            {
              target: podiumFirstRef.current,
              from: { y: 80, scale: 0.95, opacity: 0 },
              duration: MOTION_DURATION.reveal,
              ease: MOTION_EASE.out,
              at: 0.18,
            },
          ],
  })

  useRevealOnScroll({
    triggerRef: listRef,
    getItems: ({ isCoarse }) => [
      {
        target: rowWrapperRefs.current,
        from: { y: isCoarse ? 22 : 28, opacity: 0 },
        duration: isCoarse ? 0.55 : MOTION_DURATION.base,
        ease: MOTION_EASE.out,
        stagger: isCoarse ? 0.07 : MOTION_STAGGER.cards,
        at: 0,
      },
    ],
  })

  useEffect(() => {
    activeSongIdRef.current = activeSongId
  }, [activeSongId])

  const effectiveVolume = muted ? 0 : volume

  const placeholderCoverMap = useMemo(() => {
    const map: Record<string, string> = {}
    FAVORITE_SONGS.forEach((song, index) => {
      map[song.id] = buildPlaceholderCoverDataUri(
        index,
        getFallbackAlbumPalette(index),
      )
    })
    return map
  }, [])

  const revokeBlobUrl = useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current)
      blobUrlRef.current = null
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (audio) {
      audio.volume = effectiveVolume
    }
  }, [effectiveVolume])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return
    let cancelled = false
    const hostname = window.location.hostname
    const configuredEndpoint = import.meta.env.VITE_SPOTIFY_PREVIEW_API_URL
    const cleanups: Array<() => void> = []

    const probeSongMetadata = async (song: FavoriteSongEntry) => {
      const target = resolveSongPreviewTarget(
        song,
        hostname,
        configuredEndpoint,
      )

      let probeUrl: string | null =
        resolvedPreviewUrlByIdRef.current[song.id] ?? target.directUrl ?? null

      if (!probeUrl && target.spotifyResolverUrl) {
        try {
          const res = await fetch(target.spotifyResolverUrl)
          if (res.ok) {
            const payload = (await res.json()) as SpotifyPreviewResolution
            if (payload.previewUrl) {
              probeUrl = payload.previewUrl
              resolvedPreviewUrlByIdRef.current[song.id] = payload.previewUrl
            }
          }
        } catch {
          probeUrl = null
        }
      }

      if (cancelled || !probeUrl) return

      const probe = new Audio()
      probe.crossOrigin = 'anonymous'
      probe.preload = 'metadata'
      let triedFallback = false

      const cleanupProbe = () => {
        probe.onloadedmetadata = null
        probe.ondurationchange = null
        probe.onerror = null
        probe.removeAttribute('src')
        probe.load()
      }
      cleanups.push(cleanupProbe)

      const recordDuration = () => {
        if (cancelled) return
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          const realDuration = probe.duration
          setDurationById((prev) =>
            prev[song.id] === realDuration
              ? prev
              : { ...prev, [song.id]: realDuration },
          )
          cleanupProbe()
        }
      }

      probe.onloadedmetadata = recordDuration
      probe.ondurationchange = recordDuration
      probe.onerror = async () => {
        if (cancelled) return
        if (!triedFallback && target.directUrl && song.spotifyTrackId) {
          triedFallback = true
          const fallbackUrl = resolvePreviewRequestUrl(
            song.spotifyTrackId,
            hostname,
            configuredEndpoint,
          )
          if (fallbackUrl) {
            try {
              const res = await fetch(fallbackUrl)
              if (res.ok) {
                const payload = (await res.json()) as SpotifyPreviewResolution
                if (
                  !cancelled &&
                  payload.previewUrl &&
                  payload.previewUrl !== probeUrl
                ) {
                  probeUrl = payload.previewUrl
                  resolvedPreviewUrlByIdRef.current[song.id] = payload.previewUrl
                  probe.src = payload.previewUrl
                  probe.load()
                  return
                }
              }
            } catch {
              // Ignore probe failure and clean up below
            }
          }
        }
        cleanupProbe()
      }

      probe.src = probeUrl
      probe.load()
    }

    for (const song of FAVORITE_SONGS) {
      void probeSongMetadata(song)
    }

    return () => {
      cancelled = true
      for (const cleanup of cleanups) {
        cleanup()
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      requestGenRef.current += 1
      const audio = audioRef.current
      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
        audioRef.current = null
      }
      revokeBlobUrl()
    }
  }, [revokeBlobUrl])

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (audioRef.current) return audioRef.current
    const audio = new Audio()
    audio.crossOrigin = 'anonymous'
    audio.preload = 'auto'
    audio.volume = muted ? 0 : volume
    audio.onloadedmetadata = () => {
      const currentId = activeSongIdRef.current
      if (!currentId) return
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationById((prev) => ({ ...prev, [currentId]: audio.duration }))
        if (pendingSeekSecRef.current > 0) {
          const target = Math.min(
            Math.max(0, audio.duration - 0.1),
            pendingSeekSecRef.current,
          )
          audio.currentTime = target
          pendingSeekSecRef.current = 0
          setElapsedById((prev) => ({ ...prev, [currentId]: target }))
        }
      }
    }
    audio.ontimeupdate = () => {
      const currentId = activeSongIdRef.current
      if (!currentId) return
      setElapsedById((prev) => ({ ...prev, [currentId]: audio.currentTime }))
    }
    audio.onended = () => {
      const currentId = activeSongIdRef.current
      audio.currentTime = 0
      if (currentId) {
        setElapsedById((prev) => ({ ...prev, [currentId]: 0 }))
      }
      setPlaybackState('idle')
    }
    audio.onerror = () => {
      const currentId = activeSongIdRef.current
      if (currentId) {
        setElapsedById((prev) => ({ ...prev, [currentId]: 0 }))
      }
      setPlaybackState('unavailable')
      setStatusMessage('Audio preview unavailable for this slot.')
    }
    audioRef.current = audio
    return audio
  }, [muted, volume])

  const handleToggleSong = useCallback(
    async (song: FavoriteSongEntry, index: number) => {
      const audio = ensureAudioElement()
      audio.volume = muted ? 0 : volume

      if (activeSongId === song.id) {
        if (playbackState === 'playing') {
          audio.pause()
          setPlaybackState('paused')
          return
        }
        if (playbackState === 'paused') {
          try {
            await audio.play()
            setPlaybackState('playing')
            setStatusMessage(null)
          } catch {
            setPlaybackState('unavailable')
            setStatusMessage('Unable to start audio playback in this browser.')
          }
          return
        }
      }

      const generation = requestGenRef.current + 1
      requestGenRef.current = generation

      audio.pause()
      audio.currentTime = 0
      revokeBlobUrl()

      const savedSeek = elapsedById[song.id] ?? 0
      const baseDuration = durationById[song.id]
      pendingSeekSecRef.current =
        savedSeek > 0 &&
        baseDuration !== undefined &&
        savedSeek < baseDuration - 0.25
          ? savedSeek
          : 0

      activeSongIdRef.current = song.id
      setActiveSongId(song.id)
      setPlaybackState('loading')
      setStatusMessage(null)

      const hostname =
        typeof window !== 'undefined' ? window.location.hostname : ''
      const target = resolveSongPreviewTarget(
        song,
        hostname,
        import.meta.env.VITE_SPOTIFY_PREVIEW_API_URL,
      )

      let playableUrl: string | null =
        resolvedPreviewUrlByIdRef.current[song.id] ?? target.directUrl

      if (!playableUrl && target.spotifyResolverUrl) {
        try {
          const res = await fetch(target.spotifyResolverUrl)
          if (res.ok) {
            const payload = (await res.json()) as SpotifyPreviewResolution
            playableUrl = payload.previewUrl ?? null
            if (playableUrl) {
              resolvedPreviewUrlByIdRef.current[song.id] = playableUrl
            }
          }
        } catch {
          playableUrl = null
        }
      }

      if (requestGenRef.current !== generation) return

      if (!playableUrl && target.useSampleAudio) {
        const sampleUrl = createAmbientPreviewBlobUrl(index, song.durationSec)
        blobUrlRef.current = sampleUrl
        playableUrl = sampleUrl
      }

      if (!playableUrl) {
        setPlaybackState('unavailable')
        setStatusMessage(
          'Add a preview URL or Spotify track ID to play this track.',
        )
        return
      }

      audio.src = playableUrl
      try {
        await audio.play()
        if (requestGenRef.current !== generation) return
        setPlaybackState('playing')
      } catch {
        if (requestGenRef.current !== generation) return
        if (target.directUrl && song.spotifyTrackId) {
          const fallbackUrl = resolvePreviewRequestUrl(
            song.spotifyTrackId,
            hostname,
            import.meta.env.VITE_SPOTIFY_PREVIEW_API_URL,
          )
          if (fallbackUrl) {
            try {
              const res = await fetch(fallbackUrl)
              if (res.ok) {
                const payload = (await res.json()) as SpotifyPreviewResolution
                if (
                  payload.previewUrl &&
                  payload.previewUrl !== playableUrl &&
                  requestGenRef.current === generation
                ) {
                  audio.src = payload.previewUrl
                  await audio.play()
                  if (requestGenRef.current !== generation) return
                  setPlaybackState('playing')
                  return
                }
              }
            } catch {
              // Fall through to unavailable state
            }
          }
        }
        if (requestGenRef.current !== generation) return
        setPlaybackState('unavailable')
        setStatusMessage('Playback could not start.')
      }
    },
    [
      activeSongId,
      durationById,
      elapsedById,
      ensureAudioElement,
      muted,
      playbackState,
      revokeBlobUrl,
      volume,
    ],
  )

  const handleSeekRatio = useCallback(
    (song: FavoriteSongEntry, ratio: number) => {
      const cardDuration = durationById[song.id]
      if (!cardDuration || !Number.isFinite(cardDuration) || cardDuration <= 0) {
        return
      }
      const targetSec = computeScrubTargetTimeSec(ratio, cardDuration)
      setElapsedById((prev) => ({ ...prev, [song.id]: targetSec }))

      if (activeSongId === song.id && audioRef.current) {
        const audio = audioRef.current
        const bounded =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.min(Math.max(0, audio.duration - 0.05), targetSec)
            : targetSec
        audio.currentTime = bounded
      } else {
        pendingSeekSecRef.current = targetSec
      }
    },
    [activeSongId, durationById],
  )

  const handleScrubPointer = useCallback(
    (song: FavoriteSongEntry, e: ReactPointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect()
      const ratio = computeHorizontalSliderRatio(
        e.clientX,
        rect.left,
        rect.width,
      )
      handleSeekRatio(song, ratio)
    },
    [handleSeekRatio],
  )

  const handleVolumeRatio = useCallback((nextVolume: number) => {
    const clamped = clampPreviewVolume(nextVolume)
    if (clamped > 0) {
      lastPositiveVolumeRef.current = clamped
      setMuted(false)
    } else {
      setMuted(true)
    }
    setVolume(clamped)
  }, [])

  const handleToggleMute = useCallback(() => {
    if (muted || volume === 0) {
      const restored =
        lastPositiveVolumeRef.current > 0
          ? lastPositiveVolumeRef.current
          : DEFAULT_PREVIEW_VOLUME
      setVolume(restored)
      setMuted(false)
      return
    }
    if (volume > 0) {
      lastPositiveVolumeRef.current = volume
    }
    setMuted(true)
  }, [muted, volume])

  const { first, second, third, rest } = useMemo(
    () => splitPodiumAndRestSongs(FAVORITE_SONGS),
    [],
  )

  const activeIndex = FAVORITE_SONGS.findIndex(
    (song) => song.id === activeSongId,
  )
  const activeSong = activeIndex >= 0 ? FAVORITE_SONGS[activeIndex] : null
  const activeTheme =
    activeSong !== null
      ? buildSongCardTheme(
          palettesById[activeSong.id] ?? getFallbackAlbumPalette(activeIndex),
        )
      : null

  const volumePercent = Math.round(effectiveVolume * 100)
  const isMutedOrZero = muted || volume === 0

  const renderScrubber = (
    song: FavoriteSongEntry,
    cardDuration: number | undefined,
    cardElapsed: number,
    progress: PreloadedAudioPreviewDisplay,
    accentColor: string,
  ) => (
    <div className="min-w-0 flex-1">
      <div
        role="slider"
        tabIndex={0}
        data-testid={`favorite-song-scrubber-${song.id}`}
        aria-label={`Playback position for ${song.title}`}
        aria-valuemin={0}
        aria-valuemax={cardDuration ? Math.round(cardDuration) : 0}
        aria-valuenow={Math.round(cardElapsed)}
        aria-valuetext={
          progress.isDurationLoaded
            ? `${progress.elapsedLabel} of ${progress.durationLabel}`
            : `${progress.elapsedLabel} of loading duration`
        }
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          handleScrubPointer(song, e)
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return
          handleScrubPointer(song, e)
        }}
        onKeyDown={(e) => {
          const stepRatio = 2 / Math.max(10, cardDuration ?? 10)
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault()
            handleSeekRatio(song, progress.progressRatio + stepRatio)
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault()
            handleSeekRatio(song, progress.progressRatio - stepRatio)
          } else if (e.key === 'Home') {
            e.preventDefault()
            handleSeekRatio(song, 0)
          } else if (e.key === 'End') {
            e.preventDefault()
            handleSeekRatio(song, 1)
          }
        }}
        className="group/scrub relative flex h-7 w-full cursor-pointer items-center touch-none select-none"
      >
        <div className="relative h-1 w-full overflow-hidden rounded-full bg-ink/20">
          <div
            style={{
              width: `${(progress.progressRatio * 100).toFixed(2)}%`,
              backgroundColor: accentColor,
            }}
            className="h-full transition-[width] duration-75 ease-linear"
          />
        </div>
        <span
          aria-hidden="true"
          style={{
            left: `${(progress.progressRatio * 100).toFixed(2)}%`,
            backgroundColor: accentColor,
          }}
          className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-black transition-transform duration-150 group-hover/scrub:scale-125"
        />
      </div>

      <div className="flex items-center justify-between font-sans text-[11px] tabular-nums text-ink/75">
        <span>{progress.elapsedLabel}</span>
        <span
          data-testid={`favorite-song-duration-${song.id}`}
          data-duration-loaded={progress.isDurationLoaded ? 'true' : 'false'}
        >
          {progress.durationLabel}
        </span>
      </div>
    </div>
  )

  const renderPodiumCard = (
    song: FavoriteSongEntry,
    rankIndex: number,
    isCenterFirst: boolean,
  ) => {
    const isSecond = rankIndex === 1
    const isSelected = activeSongId === song.id
    const isLoading = isSelected && playbackState === 'loading'
    const isPlaying = isSelected && playbackState === 'playing'
    const isPaused = isSelected && playbackState === 'paused'

    const cardDuration = durationById[song.id]
    const cardElapsed = elapsedById[song.id] ?? 0
    const progress = resolvePreloadedPreviewDisplay(cardElapsed, cardDuration)

    const fallbackPalette = getFallbackAlbumPalette(rankIndex)
    const palette = palettesById[song.id] ?? fallbackPalette
    const theme = buildSongCardTheme(palette)

    const useFallbackCover = !song.coverUrl || Boolean(brokenCoverIds[song.id])
    const coverSrc = useFallbackCover
      ? placeholderCoverMap[song.id]
      : song.coverUrl!

    const rankLabel = String(rankIndex + 1).padStart(2, '0')
    const cardCornerExtent = isCenterFirst ? 34 : isSecond ? 30 : 26
    const coverCornerExtent = isCenterFirst ? 22 : isSecond ? 19 : 16

    const orderClass = isCenterFirst
      ? 'order-1 md:order-2'
      : isSecond
        ? 'order-2 md:order-1'
        : 'order-3 md:order-3'

    const cardPaddingClass = isCenterFirst
      ? 'p-5 sm:p-6 md:pb-8'
      : isSecond
        ? 'p-4 sm:p-5 md:pb-6'
        : 'p-3.5 sm:p-4'

    const titleSizeClass = isCenterFirst
      ? 'text-xl sm:text-2xl'
      : isSecond
        ? 'text-[1.05rem] sm:text-lg'
        : 'text-[0.95rem] sm:text-[1rem]'

    const podiumWrapperRef =
      rankIndex === 0
        ? podiumFirstRef
        : rankIndex === 1
          ? podiumSecondRef
          : podiumThirdRef

    return (
      <div
        key={song.id}
        className={orderClass}
        style={
          isCenterFirst
            ? { filter: 'drop-shadow(0 22px 38px rgba(0, 0, 0, 0.78))' }
            : undefined
        }
      >
        <div ref={podiumWrapperRef}>
          <SquircleFrame
            as="article"
            cornerExtent={cardCornerExtent}
          borderColor={
            isPlaying || isPaused ? theme.accentColor : theme.borderColor
          }
          borderWidth={1.25}
          data-testid={`favorite-song-card-${song.id}`}
          data-rank={rankIndex + 1}
          data-average-color={theme.averageRgb}
          data-playback={isSelected ? playbackState : 'idle'}
          style={{
            backgroundImage: theme.gradientBackground,
          }}
          className={`group flex flex-col justify-between ${cardPaddingClass}`}
        >
          <div>
            <SquircleFrame
              as="div"
              cornerExtent={coverCornerExtent}
              borderColor="rgba(244, 244, 240, 0.16)"
              borderWidth={1}
              className="aspect-square w-full bg-black"
            >
              <img
                src={coverSrc}
                alt={`${song.title} — ${song.artist} cover artwork`}
                crossOrigin={useFallbackCover ? undefined : 'anonymous'}
                draggable={false}
                loading="lazy"
                decoding="async"
                onLoad={(e) => {
                  const sampled = samplePaletteFromImageElement(
                    e.currentTarget,
                    rankIndex,
                  )
                  if (sampled) {
                    setPalettesById((prev) =>
                      prev[song.id] ? prev : { ...prev, [song.id]: sampled },
                    )
                  }
                }}
                onError={() => {
                  if (!useFallbackCover) {
                    setBrokenCoverIds((prev) => ({ ...prev, [song.id]: true }))
                  }
                }}
                className="h-full w-full object-cover select-none transition-transform duration-500 ease-out group-hover:scale-[1.02]"
              />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20"
              />

              <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
                <span
                  style={{ color: theme.accentColor }}
                  className="font-display text-xs font-bold tabular-nums"
                >
                  #{rankIndex + 1}
                </span>
                {song.album && (
                  <span className="truncate font-sans text-[11px] text-ink/85">
                    {song.album}
                  </span>
                )}
              </div>
            </SquircleFrame>

            <div className={isCenterFirst ? 'mt-4 text-center' : 'mt-3.5 text-center'}>
              <div className="flex items-center justify-center gap-2">
                <span
                  aria-hidden="true"
                  style={{ color: theme.accentColor }}
                  className="font-display text-[11px] font-bold tabular-nums"
                >
                  {rankLabel}
                </span>
                <h3
                  className={`truncate font-sans font-medium tracking-tight text-ink ${titleSizeClass}`}
                >
                  {song.title}
                </h3>
              </div>
              <p className="mt-0.5 truncate font-sans text-xs text-ink/80">
                {song.artist}
              </p>
            </div>
          </div>

          <div
            className={`border-t border-ink/12 pt-3 ${
              isCenterFirst ? 'mt-5 md:mt-7' : isSecond ? 'mt-4 md:mt-5' : 'mt-3'
            }`}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                data-testid={`favorite-song-toggle-${song.id}`}
                onClick={() => {
                  void handleToggleSong(song, rankIndex)
                }}
                aria-label={
                  isPlaying
                    ? `Pause preview for ${song.title}`
                    : isPaused
                      ? `Resume preview for ${song.title}`
                      : `Play preview for ${song.title}`
                }
                style={{
                  borderColor:
                    isPlaying || isPaused ? theme.accentColor : undefined,
                }}
                className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors duration-150 ${
                  isPlaying || isPaused
                    ? 'bg-black/90 text-ink'
                    : 'border-ink/20 bg-black/75 text-ink/90 hover:border-ink/40 hover:text-ink'
                }`}
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play
                    className="h-4 w-4 translate-x-[0.5px] fill-current"
                    aria-hidden="true"
                  />
                )}
              </button>

              {renderScrubber(
                song,
                cardDuration,
                cardElapsed,
                progress,
                theme.accentColor,
              )}

              {song.externalUrl && (
                <a
                  href={song.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${song.title} external link`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-ink/15 bg-black/75 text-ink/80 transition-colors duration-150 hover:border-ink/35 hover:text-ink"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
          </SquircleFrame>
        </div>
      </div>
    )
  }

  const renderHorizontalRow = (song: FavoriteSongEntry, rankIndex: number) => {
    const isSelected = activeSongId === song.id
    const isLoading = isSelected && playbackState === 'loading'
    const isPlaying = isSelected && playbackState === 'playing'
    const isPaused = isSelected && playbackState === 'paused'

    const cardDuration = durationById[song.id]
    const cardElapsed = elapsedById[song.id] ?? 0
    const progress = resolvePreloadedPreviewDisplay(cardElapsed, cardDuration)

    const fallbackPalette = getFallbackAlbumPalette(rankIndex)
    const palette = palettesById[song.id] ?? fallbackPalette
    const theme = buildSongCardTheme(palette)

    const useFallbackCover = !song.coverUrl || Boolean(brokenCoverIds[song.id])
    const coverSrc = useFallbackCover
      ? placeholderCoverMap[song.id]
      : song.coverUrl!

    const rankLabel = String(rankIndex + 1).padStart(2, '0')

    return (
      <div
        key={song.id}
        ref={(el) => {
          rowWrapperRefs.current[rankIndex - 3] = el
        }}
      >
        <SquircleFrame
          as="article"
          cornerExtent={24}
        borderColor={
          isPlaying || isPaused ? theme.accentColor : theme.borderColor
        }
        borderWidth={1.25}
        data-testid={`favorite-song-card-${song.id}`}
        data-rank={rankIndex + 1}
        data-average-color={theme.averageRgb}
        data-playback={isSelected ? playbackState : 'idle'}
        style={{
          backgroundImage: theme.gradientBackground,
        }}
        className="group flex flex-col gap-3.5 px-4 py-3.5 sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:gap-5"
      >
        <div className="flex min-w-0 items-center gap-3.5 lg:w-[38%] lg:shrink-0">
          <span
            style={{ color: theme.accentColor }}
            className="w-6 shrink-0 font-display text-xs font-bold tabular-nums sm:text-sm"
          >
            {rankLabel}
          </span>

          <SquircleFrame
            as="div"
            cornerExtent={12}
            borderColor="rgba(244, 244, 240, 0.16)"
            borderWidth={1}
            className="h-14 w-14 shrink-0 bg-black sm:h-16 sm:w-16"
          >
            <img
              src={coverSrc}
              alt={`${song.title} — ${song.artist} cover artwork`}
              crossOrigin={useFallbackCover ? undefined : 'anonymous'}
              draggable={false}
              loading="lazy"
              decoding="async"
              onLoad={(e) => {
                const sampled = samplePaletteFromImageElement(
                  e.currentTarget,
                  rankIndex,
                )
                if (sampled) {
                  setPalettesById((prev) =>
                    prev[song.id] ? prev : { ...prev, [song.id]: sampled },
                  )
                }
              }}
              onError={() => {
                if (!useFallbackCover) {
                  setBrokenCoverIds((prev) => ({ ...prev, [song.id]: true }))
                }
              }}
              className="h-full w-full object-cover select-none"
            />
          </SquircleFrame>

          <button
            type="button"
            data-testid={`favorite-song-toggle-${song.id}`}
            onClick={() => {
              void handleToggleSong(song, rankIndex)
            }}
            aria-label={
              isPlaying
                ? `Pause preview for ${song.title}`
                : isPaused
                  ? `Resume preview for ${song.title}`
                  : `Play preview for ${song.title}`
            }
            style={{
              borderColor:
                isPlaying || isPaused ? theme.accentColor : undefined,
            }}
            className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors duration-150 ${
              isPlaying || isPaused
                ? 'bg-black/90 text-ink'
                : 'border-ink/20 bg-black/75 text-ink/90 hover:border-ink/40 hover:text-ink'
            }`}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="h-4 w-4 translate-x-[0.5px] fill-current"
                aria-hidden="true"
              />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <h3 className="truncate font-sans text-[1rem] font-medium tracking-tight text-ink">
              {song.title}
            </h3>
            <p className="mt-0.5 truncate font-sans text-xs text-ink/80">
              {song.artist}
              {song.album ? ` · ${song.album}` : ''}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-4">
          {renderScrubber(
            song,
            cardDuration,
            cardElapsed,
            progress,
            theme.accentColor,
          )}

          {song.externalUrl && (
            <a
              href={song.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${song.title} external link`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-ink/15 bg-black/75 text-ink/80 transition-colors duration-150 hover:border-ink/35 hover:text-ink"
            >
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
        </SquircleFrame>
      </div>
    )
  }

  return (
    <section
      id="songs"
      data-testid="favorite-songs-section"
      className="scroll-mt-14 border-t border-line bg-base py-16 md:py-24"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-6 border-b border-ink/10 px-6 pb-8 md:px-12">
        <div>
          <KineticSectionHeading text="songs" />
          <p className="mt-3 max-w-xl font-sans text-sm text-muted sm:text-[1rem]">
            Tracks on repeat — top 3 rotation and shelf.
          </p>
        </div>

        <div
          data-testid="songs-global-volume-bar"
          className="flex min-h-[44px] items-center gap-3 rounded-lg border border-ink/14 bg-obsidian/70 px-3.5 py-2"
        >
          <button
            type="button"
            data-testid="songs-global-mute"
            onClick={handleToggleMute}
            aria-label={
              isMutedOrZero
                ? 'Unmute track previews'
                : 'Mute track previews'
            }
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border border-ink/16 bg-black/80 text-ink/90 transition-colors duration-150 hover:border-ink/35 hover:text-ink"
          >
            {isMutedOrZero ? (
              <VolumeX className="h-4 w-4 text-accent" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <div
            role="slider"
            tabIndex={0}
            data-testid="songs-global-volume"
            aria-label="Global preview volume"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={volumePercent}
            aria-valuetext={`${volumePercent}%`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              const rect = e.currentTarget.getBoundingClientRect()
              handleVolumeRatio(
                computeHorizontalSliderRatio(e.clientX, rect.left, rect.width),
              )
            }}
            onPointerMove={(e) => {
              if (e.buttons !== 1) return
              const rect = e.currentTarget.getBoundingClientRect()
              handleVolumeRatio(
                computeHorizontalSliderRatio(e.clientX, rect.left, rect.width),
              )
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault()
                handleVolumeRatio(effectiveVolume + 0.08)
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault()
                handleVolumeRatio(effectiveVolume - 0.08)
              } else if (e.key === 'Home') {
                e.preventDefault()
                handleVolumeRatio(0)
              } else if (e.key === 'End') {
                e.preventDefault()
                handleVolumeRatio(1)
              }
            }}
            className="relative flex h-8 w-32 cursor-pointer items-center touch-none select-none sm:w-40"
          >
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-ink/20">
              <div
                style={{
                  width: `${volumePercent}%`,
                  backgroundColor: isMutedOrZero
                    ? '#d71921'
                    : (activeTheme?.accentColor ?? '#f4f4f0'),
                }}
                className="h-full transition-[width] duration-75 ease-linear"
              />
            </div>
            <span
              aria-hidden="true"
              style={{
                left: `${volumePercent}%`,
              }}
              className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full border border-black bg-ink"
            />
          </div>

          <span
            data-testid="songs-global-volume-value"
            className="w-9 shrink-0 text-right font-sans text-xs tabular-nums text-ink/85"
          >
            {volumePercent}%
          </span>
        </div>
      </div>

      <div className="mx-auto mt-10 w-full max-w-6xl px-6 md:px-12">
        <div
          ref={podiumRef}
          data-testid="songs-podium"
          className="grid grid-cols-1 gap-4 md:grid-cols-[1.09fr_1.28fr_0.93fr] md:items-end md:gap-2.5 lg:gap-3"
        >
          {first && renderPodiumCard(first, 0, true)}
          {second && renderPodiumCard(second, 1, false)}
          {third && renderPodiumCard(third, 2, false)}
        </div>

        {rest.length > 0 && (
          <div
            ref={listRef}
            data-testid="songs-list"
            className="mt-8 flex flex-col gap-3"
          >
            {rest.map((song, idx) => renderHorizontalRow(song, idx + 3))}
          </div>
        )}

        {(activeSong || statusMessage) && (
          <div
            role="status"
            aria-live="polite"
            data-testid="favorite-songs-status"
            className="mt-5 flex flex-wrap items-center justify-between gap-2 font-sans text-xs text-muted"
          >
            <span>
              {statusMessage ??
                (activeSong
                  ? `${playbackState === 'playing' ? 'Playing preview' : playbackState === 'paused' ? 'Paused' : 'Ready'}: ${activeSong.title}${activeSong.isPlaceholder ? ' (placeholder sample)' : ''}`
                  : '')}
            </span>
          </div>
        )}
      </div>
    </section>
  )
}
