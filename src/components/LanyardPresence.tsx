import {
  Loader2,
  Pause,
  Play,
  Square,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { siDiscord, siSpotify } from 'simple-icons'
import { gsap } from '../lib/gsap'
import {
  calculateSpotifyProgress,
  EMPTY_LANYARD,
  getDiscordStatusMeta,
  LANYARD_API_URL,
  LANYARD_USER_ID,
  LANYARD_WS_URL,
  parseLanyardResponse,
  type LanyardSnapshot,
} from '../utils/lanyard'
import {
  calculateAudioPreviewProgress,
  clampPreviewVolume,
  computeVerticalSliderVolume,
  computeVisualizerBars,
  decayVisualizerBars,
  DEFAULT_PREVIEW_VOLUME,
  resolvePreviewRequestUrl,
  VISUALIZER_BAR_COUNT,
  VISUALIZER_MIN_LEVEL,
  type PreviewPlaybackState,
  type SpotifyPreviewResolution,
} from '../utils/spotifyPreview'

import type { TelemetryClusterId } from '../utils/telemetryField'

const REST_FALLBACK_POLL_MS = 30_000

interface LanyardPresenceProps {
  introPhase?: 'loading' | 'morphing' | 'done'
  embedded?: boolean
  onTelemetryPulse?: (clusterId: TelemetryClusterId) => void
}

export function LanyardPresence({
  introPhase = 'done',
  embedded = false,
  onTelemetryPulse,
}: LanyardPresenceProps) {
  const [presence, setPresence] = useState<LanyardSnapshot>(EMPTY_LANYARD)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [brokenImages, setBrokenImages] = useState<Record<string, true>>({})
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewState, setPreviewState] = useState<PreviewPlaybackState>('idle')
  const [previewElapsedSec, setPreviewElapsedSec] = useState<number>(0)
  const [previewDurationSec, setPreviewDurationSec] = useState<number>(30)
  const [previewVolume, setPreviewVolume] = useState<number>(DEFAULT_PREVIEW_VOLUME)
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null)
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null)
  const visualizerBarRefs = useRef<(HTMLSpanElement | null)[]>([])
  const visualizerLevelsRef = useRef<number[]>(
    Array.from({ length: VISUALIZER_BAR_COUNT }, () => VISUALIZER_MIN_LEVEL),
  )
  const previewVolumeRef = useRef<number>(DEFAULT_PREVIEW_VOLUME)
  const lastNonZeroVolumeRef = useRef<number>(DEFAULT_PREVIEW_VOLUME)
  const volumeDockWrapRef = useRef<HTMLDivElement>(null)
  const volumeDockInnerRef = useRef<HTMLDivElement>(null)
  const volumeDockMountedRef = useRef<boolean>(false)
  const volumeDockTimelineRef = useRef<gsap.core.Timeline | null>(null)
  const volumeTrackRef = useRef<HTMLDivElement>(null)
  const isDraggingVolumeRef = useRef<boolean>(false)
  const prevDiscordSigRef = useRef<string | null>(null)
  const prevSpotifyTrackRef = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    let mounted = true
    let activeController: AbortController | null = null
    let ws: WebSocket | null = null
    let heartbeatId = 0
    let reconnectTimerId = 0
    let pollTimerId = 0

    const fetchRest = async () => {
      activeController?.abort()
      const controller = new AbortController()
      activeController = controller
      try {
        const res = await fetch(LANYARD_API_URL, { signal: controller.signal })
        if (!res.ok) return
        const json: unknown = await res.json()
        if (mounted && !controller.signal.aborted) {
          setPresence(parseLanyardResponse(json))
          setNowMs(Date.now())
        }
      } catch {
        // Silently preserve last known state if transient fetch fails
      }
    }

    const connectSocket = () => {
      if (!mounted || typeof WebSocket === 'undefined') return
      let socket: WebSocket
      try {
        socket = new WebSocket(LANYARD_WS_URL)
      } catch {
        return
      }
      ws = socket

      ws.onmessage = (event) => {
        if (!mounted || typeof event.data !== 'string') return
        try {
          const msg = JSON.parse(event.data) as {
            op?: number
            t?: string
            d?: { heartbeat_interval?: number }
          }
          if (msg.op === 1 && msg.d?.heartbeat_interval) {
            ws?.send(
              JSON.stringify({
                op: 2,
                d: { subscribe_to_id: LANYARD_USER_ID },
              }),
            )
            window.clearInterval(heartbeatId)
            heartbeatId = window.setInterval(() => {
              if (ws?.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ op: 3 }))
              }
            }, msg.d.heartbeat_interval)
          } else if (
            msg.op === 0 &&
            (msg.t === 'INIT_STATE' || msg.t === 'PRESENCE_UPDATE') &&
            msg.d
          ) {
            setPresence(parseLanyardResponse(msg.d))
            setNowMs(Date.now())
          }
        } catch {
          // Ignore malformed frame
        }
      }

      ws.onclose = () => {
        window.clearInterval(heartbeatId)
        if (!mounted) return
        reconnectTimerId = window.setTimeout(connectSocket, 10_000)
      }
    }

    void fetchRest()
    connectSocket()
    pollTimerId = window.setInterval(() => {
      void fetchRest()
    }, REST_FALLBACK_POLL_MS)

    return () => {
      mounted = false
      activeController?.abort()
      window.clearInterval(heartbeatId)
      window.clearTimeout(reconnectTimerId)
      window.clearInterval(pollTimerId)
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close()
        } else if (ws.readyState === WebSocket.CONNECTING) {
          const pendingSocket = ws
          pendingSocket.onopen = () => pendingSocket.close()
          pendingSocket.onmessage = null
          pendingSocket.onclose = null
        }
      }
    }
  }, [])

  const isListeningSpotify = Boolean(presence.spotify)

  useEffect(() => {
    if (!isListeningSpotify) return
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [isListeningSpotify])

  const statusMeta = getDiscordStatusMeta(presence.status)
  const spotify = presence.spotify
  const activeTrackId = spotify?.trackId ?? null

  // Restrained micro-pulses when Discord presence or Spotify track changes live after intro settles
  const discordSignature = `${presence.loaded ? '1' : '0'}:${presence.status}:${presence.gameActivity?.name ?? ''}`
  useEffect(() => {
    if (introPhase !== 'done' || reducedMotion || !presence.loaded) {
      if (presence.loaded) prevDiscordSigRef.current = discordSignature
      return
    }
    if (
      prevDiscordSigRef.current !== null &&
      prevDiscordSigRef.current !== discordSignature
    ) {
      onTelemetryPulse?.('discord')
    }
    prevDiscordSigRef.current = discordSignature
  }, [discordSignature, presence.loaded, introPhase, reducedMotion, onTelemetryPulse])

  useEffect(() => {
    if (introPhase !== 'done' || reducedMotion || !presence.loaded) {
      if (presence.loaded) prevSpotifyTrackRef.current = activeTrackId
      return
    }
    if (
      prevSpotifyTrackRef.current !== undefined &&
      prevSpotifyTrackRef.current !== activeTrackId &&
      activeTrackId !== null
    ) {
      onTelemetryPulse?.('spotify')
    }
    prevSpotifyTrackRef.current = activeTrackId
  }, [activeTrackId, presence.loaded, introPhase, reducedMotion, onTelemetryPulse])

  useEffect(() => {
    const cleanupAudioGraph = () => {
      try {
        sourceNodeRef.current?.disconnect()
      } catch {
        // Ignore disconnect errors on already-detached nodes
      }
      sourceNodeRef.current = null
      analyserRef.current = null
      freqDataRef.current = null

      const existingAudio = audioRef.current
      if (existingAudio) {
        existingAudio.pause()
        existingAudio.removeAttribute('src')
        existingAudio.load()
        audioRef.current = null
      }
    }

    cleanupAudioGraph()

    if (!activeTrackId) {
      return
    }

    let cancelled = false
    const controller = new AbortController()

    const resolvePreview = async () => {
      setPreviewState('loading')
      setPreviewUrl(null)
      setPreviewElapsedSec(0)
      setPreviewDurationSec(30)

      const endpointUrl =
        typeof window !== 'undefined'
          ? resolvePreviewRequestUrl(
              activeTrackId,
              window.location.hostname,
              import.meta.env.VITE_SPOTIFY_PREVIEW_API_URL,
            )
          : null

      let resolvedUrl: string | null = null
      if (endpointUrl) {
        try {
          const res = await fetch(endpointUrl, { signal: controller.signal })
          if (res.ok) {
            const data = (await res.json()) as SpotifyPreviewResolution
            resolvedUrl = data.previewUrl ?? null
          }
        } catch {
          // Preview unavailable
        }
      }

      if (cancelled || controller.signal.aborted) return
      setPreviewUrl(resolvedUrl)
      setPreviewState(resolvedUrl ? 'idle' : 'unavailable')
    }

    void resolvePreview()

    return () => {
      cancelled = true
      controller.abort()
      try {
        sourceNodeRef.current?.disconnect()
      } catch {
        // Ignore disconnect errors during cleanup
      }
      sourceNodeRef.current = null
      analyserRef.current = null
      freqDataRef.current = null

      const audio = audioRef.current
      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
        audioRef.current = null
      }
    }
  }, [activeTrackId])

  useEffect(() => {
    return () => {
      const ctx = audioContextRef.current
      audioContextRef.current = null
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => undefined)
      }
    }
  }, [])

  const ensureAudioAnalyser = (audio: HTMLAudioElement) => {
    if (typeof window === 'undefined') return
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return

    try {
      let ctx = audioContextRef.current
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx()
        audioContextRef.current = ctx
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined)
      }

      if (!sourceNodeRef.current || !analyserRef.current) {
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 128
        analyser.smoothingTimeConstant = 0.72
        const source = ctx.createMediaElementSource(audio)
        source.connect(analyser)
        analyser.connect(ctx.destination)
        sourceNodeRef.current = source
        analyserRef.current = analyser
        freqDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
      }
    } catch {
      // Fall back cleanly if browser blocks Web Audio graph creation
    }
  }

  const handleTogglePreview = () => {
    if (!previewUrl || previewState === 'loading' || previewState === 'unavailable') {
      return
    }

    let audio = audioRef.current
    if (!audio) {
      audio = new Audio()
      audio.crossOrigin = 'anonymous'
      audio.preload = 'auto'
      audio.src = previewUrl
      audio.volume = previewVolumeRef.current
      audio.onloadedmetadata = () => {
        if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
          setPreviewDurationSec(audio.duration)
        }
      }
      audio.ontimeupdate = () => {
        if (audio) {
          setPreviewElapsedSec(audio.currentTime)
        }
      }
      audio.onended = () => {
        if (audio) {
          audio.currentTime = 0
        }
        setPreviewElapsedSec(0)
        setPreviewState('idle')
      }
      audio.onerror = () => {
        setPreviewElapsedSec(0)
        setPreviewState('unavailable')
      }
      audioRef.current = audio
    }

    if (previewState === 'playing') {
      audio.pause()
      setPreviewState('paused')
      return
    }

    ensureAudioAnalyser(audio)

    void audio
      .play()
      .then(() => {
        setPreviewState('playing')
      })
      .catch(() => {
        setPreviewState('unavailable')
      })
  }

  const handleStopPreview = () => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
    }
    setPreviewElapsedSec(0)
    setPreviewState(previewUrl ? 'idle' : 'unavailable')
  }

  const applyPreviewVolume = useCallback((rawVolume: number) => {
    const next = clampPreviewVolume(rawVolume)
    previewVolumeRef.current = next
    if (next > 0) {
      lastNonZeroVolumeRef.current = next
    }
    setPreviewVolume(next)
    if (audioRef.current) {
      audioRef.current.volume = next
    }
  }, [])

  const handleToggleMute = () => {
    if (previewVolumeRef.current > 0) {
      applyPreviewVolume(0)
    } else {
      applyPreviewVolume(lastNonZeroVolumeRef.current || DEFAULT_PREVIEW_VOLUME)
    }
  }

  const updateVolumeFromPointer = useCallback(
    (clientY: number) => {
      const track = volumeTrackRef.current
      if (!track) return
      const rect = track.getBoundingClientRect()
      applyPreviewVolume(computeVerticalSliderVolume(clientY, rect.top, rect.height))
    },
    [applyPreviewVolume],
  )

  const handleVolumePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    isDraggingVolumeRef.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    updateVolumeFromPointer(e.clientY)
  }

  const handleVolumePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingVolumeRef.current) return
    updateVolumeFromPointer(e.clientY)
  }

  const handleVolumePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingVolumeRef.current) return
    isDraggingVolumeRef.current = false
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  const handleVolumeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 0.05
    const bigStep = 0.1
    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        e.preventDefault()
        applyPreviewVolume(previewVolumeRef.current + step)
        break
      case 'ArrowDown':
      case 'ArrowLeft':
        e.preventDefault()
        applyPreviewVolume(previewVolumeRef.current - step)
        break
      case 'PageUp':
        e.preventDefault()
        applyPreviewVolume(previewVolumeRef.current + bigStep)
        break
      case 'PageDown':
        e.preventDefault()
        applyPreviewVolume(previewVolumeRef.current - bigStep)
        break
      case 'Home':
        e.preventDefault()
        applyPreviewVolume(0)
        break
      case 'End':
        e.preventDefault()
        applyPreviewVolume(1)
        break
    }
  }

  const isPreviewActive =
    previewState === 'playing' || previewState === 'paused'

  useEffect(() => {
    const wrap = volumeDockWrapRef.current
    const inner = volumeDockInnerRef.current
    if (!wrap || !inner) return

    volumeDockTimelineRef.current?.kill()
    gsap.killTweensOf([wrap, inner])

    const dockGap = embedded ? 0 : 10

    if (!volumeDockMountedRef.current) {
      volumeDockMountedRef.current = true
      if (isPreviewActive) {
        gsap.set(wrap, { width: 40, marginLeft: dockGap, opacity: 1 })
        gsap.set(inner, { x: 0, scale: 1, filter: 'blur(0px)' })
      } else {
        gsap.set(wrap, { width: 0, marginLeft: 0, opacity: 0 })
        gsap.set(inner, { x: -12, scale: 0.8, filter: 'blur(4px)' })
      }
      return
    }

    if (reducedMotion) {
      if (isPreviewActive) {
        gsap.set(wrap, { width: 40, marginLeft: dockGap, opacity: 1 })
        gsap.set(inner, { x: 0, scale: 1, filter: 'blur(0px)' })
      } else {
        gsap.set(wrap, { width: 0, marginLeft: 0, opacity: 0 })
        gsap.set(inner, { x: -12, scale: 0.8, filter: 'blur(4px)' })
      }
      return
    }

    if (isPreviewActive) {
      const tl = gsap.timeline()
      volumeDockTimelineRef.current = tl
      tl.to(
        wrap,
        {
          width: 40,
          marginLeft: dockGap,
          opacity: 1,
          duration: 0.38,
          ease: 'power3.out',
        },
        0,
      )
      tl.fromTo(
        inner,
        { x: -12, scale: 0.8, filter: 'blur(4px)' },
        {
          x: 0,
          scale: 1,
          filter: 'blur(0px)',
          duration: 0.38,
          ease: 'power3.out',
        },
        0,
      )
    } else {
      const tl = gsap.timeline()
      volumeDockTimelineRef.current = tl
      tl.to(
        wrap,
        {
          width: 0,
          marginLeft: 0,
          opacity: 0,
          duration: 0.32,
          ease: 'power3.inOut',
        },
        0,
      )
      tl.to(
        inner,
        {
          x: -12,
          scale: 0.8,
          filter: 'blur(4px)',
          duration: 0.26,
          ease: 'power2.in',
        },
        0,
      )
    }
  }, [isPreviewActive, reducedMotion, embedded])

  useEffect(() => {
    const paintBars = (levels: readonly number[], pausedFloor: boolean) => {
      for (let i = 0; i < VISUALIZER_BAR_COUNT; i += 1) {
        const bar = visualizerBarRefs.current[i]
        if (!bar) continue
        const level = levels[i] ?? VISUALIZER_MIN_LEVEL
        bar.style.transform = `scaleY(${level.toFixed(3)})`
        bar.style.opacity = pausedFloor
          ? '0.32'
          : (0.34 + level * 0.66).toFixed(2)
      }
    }

    if (!isPreviewActive) {
      const reset = Array.from(
        { length: VISUALIZER_BAR_COUNT },
        () => VISUALIZER_MIN_LEVEL,
      )
      visualizerLevelsRef.current = reset
      paintBars(reset, true)
      return
    }

    if (reducedMotion) {
      const staticLevels = Array.from({ length: VISUALIZER_BAR_COUNT }, (_, idx) =>
        previewState === 'playing'
          ? 0.24 + Math.sin((idx / VISUALIZER_BAR_COUNT) * Math.PI) * 0.34
          : VISUALIZER_MIN_LEVEL,
      )
      visualizerLevelsRef.current = staticLevels
      paintBars(staticLevels, previewState !== 'playing')
      return
    }

    let rafId = 0

    const tick = () => {
      if (document.hidden) {
        rafId = 0
        return
      }
      const analyser = analyserRef.current
      const freqData = freqDataRef.current

      if (previewState === 'playing' && analyser && freqData) {
        analyser.getByteFrequencyData(freqData)
        const nextLevels = computeVisualizerBars(
          freqData,
          VISUALIZER_BAR_COUNT,
          visualizerLevelsRef.current,
        )
        visualizerLevelsRef.current = nextLevels
        paintBars(nextLevels, false)
        rafId = window.requestAnimationFrame(tick)
        return
      }

      const decayed = decayVisualizerBars(
        visualizerLevelsRef.current,
        VISUALIZER_BAR_COUNT,
      )
      visualizerLevelsRef.current = decayed
      const settled = decayed.every((v) => v <= VISUALIZER_MIN_LEVEL + 0.001)
      paintBars(decayed, settled)
      if (!settled) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        rafId = 0
      }
    }

    const startLoop = () => {
      if (!document.hidden && rafId === 0) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
      } else {
        startLoop()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    startLoop()
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
      }
    }
  }, [isPreviewActive, previewState, reducedMotion])

  const previewProgress = isPreviewActive
    ? calculateAudioPreviewProgress(previewElapsedSec, previewDurationSec)
    : null
  const spotifyProgress = spotify
    ? calculateSpotifyProgress(spotify.startMs, spotify.endMs, nowMs)
    : null
  const activeProgress = previewProgress ?? spotifyProgress
  const primaryPlatform = presence.platforms[0] ?? null
  const volumePercent = Math.round(previewVolume * 100)

  return (
    <div className="flex w-full items-stretch">
      <div
        data-testid="lanyard-presence"
        className={
          embedded
            ? 'min-w-0 flex-1 overflow-hidden'
            : 'editorial-plate editorial-plate-interactive min-w-0 flex-1 overflow-hidden rounded-[4px]'
        }
      >
        <div className="relative z-10">
        {/* Top Row: Discord Profile & Live Status */}
        <div
          data-telemetry-cluster="discord"
          className={`flex items-center justify-between gap-3 ${
            embedded ? 'px-0 py-1.5' : 'px-4 py-3 sm:px-5'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative h-9 w-9 shrink-0">
              {presence.user.avatarUrl && !brokenImages[presence.user.avatarUrl] ? (
                <img
                  src={presence.user.avatarUrl}
                  alt={presence.user.displayName}
                  width={36}
                  height={36}
                  decoding="async"
                  onError={() =>
                    setBrokenImages((prev) =>
                      presence.user.avatarUrl
                        ? { ...prev, [presence.user.avatarUrl]: true }
                        : prev,
                    )
                  }
                  className="h-9 w-9 rounded-full border border-ink/15 object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-surface font-display text-xs text-muted">
                  V2
                </div>
              )}
              {presence.user.decorationUrl &&
                !brokenImages[presence.user.decorationUrl] && (
                  <img
                    src={presence.user.decorationUrl}
                    alt=""
                    aria-hidden="true"
                    width={44}
                    height={44}
                    decoding="async"
                    onError={() =>
                      setBrokenImages((prev) =>
                        presence.user.decorationUrl
                          ? { ...prev, [presence.user.decorationUrl]: true }
                          : prev,
                      )
                    }
                    className="pointer-events-none absolute -inset-1 h-11 w-11 max-w-none"
                  />
                )}
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#09090b]"
                style={{ backgroundColor: statusMeta.color }}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate font-sans text-xs font-medium text-ink sm:text-sm">
                  {presence.user.displayName}
                </p>
                {presence.user.guildTag && (
                  <span className="shrink-0 font-sans text-[10px] text-muted">
                    {presence.user.guildTag}
                  </span>
                )}
              </div>
              <p className="truncate font-sans text-[11px] text-muted">
                {presence.customStatus
                  ? presence.customStatus
                  : `@${presence.user.username}`}
              </p>
            </div>
          </div>

          <div
            data-testid="lanyard-discord-status"
            className="flex shrink-0 items-center gap-2 text-right"
          >
            <div className="hidden sm:block">
              <p className="font-sans text-xs font-medium text-ink/90">
                {statusMeta.label}
              </p>
              {primaryPlatform && (
                <p className="font-sans text-[10px] text-muted">{primaryPlatform}</p>
              )}
            </div>
            <span className="font-sans text-xs font-medium text-ink/90 sm:hidden">
              {statusMeta.label}
            </span>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-muted/85"
            >
              <path d={siDiscord.path} fill="currentColor" />
            </svg>
          </div>
        </div>

        {/* Bottom Row: Live Spotify Track / Active Game / Idle */}
        <div
          data-telemetry-cluster="spotify"
          data-testid="lanyard-spotify-section"
          className={
            embedded
              ? 'mt-2.5 px-0 py-1.5'
              : 'border-t border-ink/10 px-4 py-2.5 sm:px-5'
          }
        >
          {spotify && activeProgress ? (
            <div>
              <div className="flex items-center justify-between gap-2.5">
                <a
                  href={spotify.trackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-w-0 flex-1 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {spotify.albumArtUrl && !brokenImages[spotify.albumArtUrl] ? (
                    <img
                      src={spotify.albumArtUrl}
                      alt={spotify.album || spotify.song}
                      width={32}
                      height={32}
                      decoding="async"
                      onError={() =>
                        setBrokenImages((prev) =>
                          spotify.albumArtUrl
                            ? { ...prev, [spotify.albumArtUrl]: true }
                            : prev,
                        )
                      }
                      className="h-8 w-8 shrink-0 rounded-[3px] border border-ink/15 object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-ink/15 bg-surface">
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className="h-4 w-4 text-[#1db954]"
                      >
                        <path d={siSpotify.path} fill="currentColor" />
                      </svg>
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="truncate font-sans text-xs font-medium text-ink transition-colors group-hover:text-accent">
                      {spotify.song}
                    </p>
                    <p className="truncate font-sans text-[11px] text-muted">
                      {spotify.artist}
                    </p>
                  </div>
                </a>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="mr-0.5 hidden font-sans text-[11px] tabular-nums text-muted sm:inline">
                    {activeProgress.elapsedLabel} / {activeProgress.durationLabel}
                  </span>

                  <button
                    type="button"
                    data-testid="spotify-preview-toggle"
                    onClick={handleTogglePreview}
                    disabled={
                      previewState === 'loading' || previewState === 'unavailable'
                    }
                    aria-label={
                      previewState === 'playing'
                        ? 'Pause 30-second preview'
                        : previewState === 'paused'
                          ? 'Resume 30-second preview'
                          : previewState === 'loading'
                            ? 'Loading 30-second preview'
                            : previewState === 'unavailable'
                              ? '30-second preview unavailable'
                              : 'Play 30-second preview'
                    }
                    className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 ${
                      isPreviewActive
                        ? 'border-[#1db954]/50 bg-[#1db954]/15 text-[#1db954] hover:bg-[#1db954]/25'
                        : 'border-ink/15 bg-ink/[0.04] text-ink/85 hover:border-ink/30 hover:bg-ink/10 hover:text-ink'
                    }`}
                  >
                    {previewState === 'loading' ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : previewState === 'playing' ? (
                      <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
                    ) : (
                      <Play
                        className="h-3 w-3 translate-x-[0.5px] fill-current"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  {isPreviewActive && (
                    <button
                      type="button"
                      data-testid="spotify-preview-stop"
                      onClick={handleStopPreview}
                      aria-label="Stop 30-second preview"
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] border border-ink/15 bg-ink/[0.04] text-ink/80 transition-colors duration-150 hover:border-ink/30 hover:bg-ink/10 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    </button>
                  )}

                  <a
                    href={spotify.trackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open track in Spotify"
                    className="ml-0.5 flex h-7 w-5 items-center justify-center text-[#1db954] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5">
                      <path d={siSpotify.path} fill="currentColor" />
                    </svg>
                  </a>
                </div>
              </div>

              {isPreviewActive && (
                <div
                  data-testid="spotify-audio-visualizer"
                  data-playing={previewState === 'playing' ? 'true' : 'false'}
                  aria-hidden="true"
                  className="mt-2.5 flex h-3.5 w-full items-end justify-between"
                >
                  {Array.from({ length: VISUALIZER_BAR_COUNT }, (_, idx) => (
                    <span
                      key={idx}
                      ref={(el) => {
                        visualizerBarRefs.current[idx] = el
                      }}
                      className="h-full w-[2px] origin-bottom rounded-full bg-[#1db954] will-change-transform"
                      style={{
                        transform: `scaleY(${VISUALIZER_MIN_LEVEL})`,
                        opacity: 0.32,
                      }}
                    />
                  ))}
                </div>
              )}

              <div
                aria-hidden="true"
                className={`${isPreviewActive ? 'mt-1.5' : 'mt-2'} h-[2px] w-full overflow-hidden rounded-full bg-ink/12`}
              >
                <div
                  data-testid="lanyard-spotify-progress"
                  className="h-full bg-[#1db954] transition-[width] duration-300 ease-linear"
                  style={{ width: `${(activeProgress.progressRatio * 100).toFixed(2)}%` }}
                />
              </div>
            </div>
          ) : presence.gameActivity ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                />
                <p className="truncate font-sans text-xs text-ink/90">
                  Playing <span className="font-medium text-ink">{presence.gameActivity.name}</span>
                  {presence.gameActivity.details
                    ? ` · ${presence.gameActivity.details}`
                    : ''}
                </p>
              </div>
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-muted/85"
              >
                <path d={siSpotify.path} fill="currentColor" />
              </svg>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-muted/85"
                >
                  <path d={siSpotify.path} fill="currentColor" />
                </svg>
                <p className="truncate font-sans text-xs text-muted">
                  Spotify quiet right now
                </p>
              </div>
              {primaryPlatform && (
                <span className="shrink-0 font-sans text-[11px] text-muted/85 sm:hidden">
                  {primaryPlatform}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      </div>

      {/* Right-side morphed vertical volume slider dock */}
      <div
        ref={volumeDockWrapRef}
        data-testid="lanyard-volume-dock"
        data-visible={isPreviewActive ? 'true' : 'false'}
        aria-hidden={!isPreviewActive}
        className={`flex min-w-0 shrink-0 items-stretch overflow-hidden ${
          isPreviewActive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div
          ref={volumeDockInnerRef}
          className={
            embedded
              ? 'box-border flex w-[40px] shrink-0 flex-col items-center justify-between gap-2 bg-obsidian/45 px-1.5 py-2 will-change-transform'
              : 'editorial-plate editorial-plate-interactive box-border flex w-[40px] shrink-0 flex-col items-center justify-between gap-2 rounded-[4px] px-1.5 py-2.5 will-change-transform'
          }
        >
          <div
            ref={volumeTrackRef}
            role="slider"
            tabIndex={isPreviewActive ? 0 : -1}
            data-testid="spotify-preview-volume"
            aria-label="Preview volume"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={volumePercent}
            aria-valuetext={`${volumePercent}%`}
            onPointerDown={handleVolumePointerDown}
            onPointerMove={handleVolumePointerMove}
            onPointerUp={handleVolumePointerUp}
            onPointerCancel={handleVolumePointerUp}
            onKeyDown={handleVolumeKeyDown}
            className="relative z-10 flex w-full flex-1 cursor-ns-resize touch-none items-center justify-center py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <div className="relative h-full w-[4px] rounded-full bg-ink/15">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 rounded-full bg-[#1db954]"
                style={{ height: `${volumePercent}%` }}
              />
              <span
                aria-hidden="true"
                className="absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-ink shadow-[0_0_8px_rgba(0,0,0,0.5)]"
                style={{ bottom: `${volumePercent}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            tabIndex={isPreviewActive ? 0 : -1}
            data-testid="spotify-preview-mute"
            onClick={handleToggleMute}
            aria-label={volumePercent === 0 ? 'Unmute preview' : 'Mute preview'}
            className="relative z-10 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {volumePercent === 0 ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : volumePercent <= 55 ? (
              <Volume1 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
