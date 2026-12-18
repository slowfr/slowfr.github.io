import { useEffect, useRef, useState } from 'react'
import { computeMusicBarLevel, HERO_CANVAS_CONFIG, mixRgb } from '../../utils/canvasMath'
import {
  DottedItemsLine,
  type SceneComponentProps,
  SceneGiantTitle,
  SceneHeading,
  SceneIndexLabel,
} from './shared'

type MusicCadence = 'ambient' | 'breakbeat' | 'sub'

const MUSIC_CADENCE_PARAMS: Record<
  MusicCadence,
  { label: string; speed: number; gain: number; waveHarmonic: number }
> = {
  ambient: { label: 'Ambient', speed: 0.85, gain: 0.9, waveHarmonic: 3.1 },
  breakbeat: { label: 'Breakbeat', speed: 2.05, gain: 1.18, waveHarmonic: 6.4 },
  sub: { label: 'Sub Bass', speed: 1.25, gain: 1.06, waveHarmonic: 2.0 },
}

function MusicSurface({
  active,
  reducedMotion,
  cursorEnabled,
}: {
  active: boolean
  reducedMotion: boolean
  cursorEnabled: boolean
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [inView, setInView] = useState(false)
  const [cadence, setCadence] = useState<MusicCadence>('breakbeat')
  const cadenceRef = useRef<MusicCadence>(cadence)
  const pulseTriggerRef = useRef<(() => void) | null>(null)
  const redrawRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    cadenceRef.current = cadence
    redrawRef.current?.()
  }, [cadence])

  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const io = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? false)
      },
      { threshold: 0.05 },
    )
    io.observe(wrap)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let pointerX = 0
    let pointerY = 0.5
    let pointerActive = false
    let hoverGain = 0
    let pulse = 0
    let pulseX = 0
    let rafId = 0
    let waveTime = 0
    let lastTime = performance.now()

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = (dt: number) => {
      ctx.clearRect(0, 0, width, height)
      const cfg = MUSIC_CADENCE_PARAMS[cadenceRef.current]
      waveTime += dt * cfg.speed
      pulse = Math.max(0, pulse - dt * 1.75)
      const targetHover = pointerActive ? 1 : 0
      hoverGain += (targetHover - hoverGain) * (dt === 0 ? 1 : Math.min(1, dt * 10))
      if (!pointerActive && hoverGain < 0.005) hoverGain = 0

      const cols = Math.max(28, Math.min(58, Math.round(width / 19)))
      const rows = 14
      const padX = 12
      const padY = 14
      const usableW = Math.max(1, width - padX * 2)
      const usableH = Math.max(1, height - padY * 2)
      const hasInteractivePeak = hoverGain > 0.06 || pulse > 0.04

      const peakPoints: Array<{ x: number; y: number }> = []

      for (let c = 0; c < cols; c += 1) {
        const tCol = cols === 1 ? 0.5 : c / (cols - 1)
        const px = tCol * 2 - 1
        const baseLevel = computeMusicBarLevel(
          px,
          pointerX,
          pointerY,
          pulse,
          pulseX,
          false,
          waveTime,
        )
        const hoverLevel = computeMusicBarLevel(
          px,
          pointerX,
          pointerY,
          pulse,
          pulseX,
          true,
          waveTime,
        )
        const rawLevel = baseLevel + (hoverLevel - baseLevel) * hoverGain
        const cadenceContour =
          cadenceRef.current === 'sub'
            ? rawLevel * (1.12 - Math.abs(px) * 0.28)
            : cadenceRef.current === 'breakbeat'
              ? rawLevel * (0.94 + 0.16 * Math.abs(Math.sin(waveTime * 2.2 + px * 5.0)))
              : rawLevel * 0.92
        const level = Math.min(1, cadenceContour * cfg.gain)
        const maxRow = Math.floor(level * (rows - 1))
        const x = padX + tCol * usableW
        peakPoints.push({ x, y: padY + (1 - level) * usableH })

        for (let r = 0; r < rows; r += 1) {
          if (r > maxRow) continue
          const tRow = r / (rows - 1)
          const y = padY + (1 - tRow) * usableH
          const isPeakCap =
            (hasInteractivePeak && r === maxRow && maxRow >= Math.floor(rows * 0.45)) ||
            (!hasInteractivePeak && r === maxRow && (c % 5 === 0 || maxRow >= 5))
          const isPulseAccent = pulse > 0.22 && r >= Math.floor(rows * 0.56)
          const color =
            isPeakCap || isPulseAccent
              ? HERO_CANVAS_CONFIG.ACCENT_RGB
              : mixRgb([72, 72, 80], HERO_CANVAS_CONFIG.INK_RGB, 0.26 + tRow * 0.68)

          ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`
          ctx.beginPath()
          ctx.arc(x, y, 1.75 + tRow * 0.85, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (peakPoints.length > 2) {
        ctx.save()
        ctx.beginPath()
        for (let i = 0; i < peakPoints.length; i += 1) {
          const pt = peakPoints[i]
          const rippleWave =
            Math.sin((i / peakPoints.length) * Math.PI * cfg.waveHarmonic + waveTime * 2.4) *
            (5 + pulse * 10)
          const wy = Math.max(padY, Math.min(height - padY, pt.y - 6 + rippleWave * 0.45))
          if (i === 0) ctx.moveTo(pt.x, wy)
          else {
            const prev = peakPoints[i - 1]
            const midX = (prev.x + pt.x) * 0.5
            ctx.quadraticCurveTo(prev.x, wy, midX, wy)
          }
        }
        ctx.strokeStyle =
          pulse > 0.18 || hoverGain > 0.15
            ? 'rgba(215, 25, 33, 0.72)'
            : 'rgba(244, 244, 240, 0.34)'
        ctx.lineWidth = 1.25
        ctx.stroke()
        ctx.restore()
      }

      if (pulse > 0.03) {
        const ringX = padX + ((pulseX + 1) * 0.5) * usableW
        const ringR = (1 - pulse) * Math.max(width, height) * 0.55
        ctx.strokeStyle = `rgba(215, 25, 33, ${pulse * 0.5})`
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(ringX, height * 0.55, ringR, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    resize()
    draw(0)

    const ro = new ResizeObserver(() => {
      resize()
      draw(0)
    })
    ro.observe(canvas)

    pulseTriggerRef.current = () => {
      pulseX = 0
      pulse = 1
      if (reducedMotion) draw(0)
    }

    if (reducedMotion || !active || !inView) {
      return () => {
        pulseTriggerRef.current = null
        ro.disconnect()
      }
    }

    const tick = (nowTime: number) => {
      if (!active || !inView || document.hidden) {
        rafId = 0
        return
      }
      const dt = Math.min(0.05, Math.max(0, (nowTime - lastTime) / 1000))
      lastTime = nowTime
      draw(dt)
      rafId = window.requestAnimationFrame(tick)
    }

    const startLoop = () => {
      if (!active || !inView || document.hidden || rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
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

    startLoop()
    document.addEventListener('visibilitychange', onVisibilityChange)

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      pointerActive = true
      pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointerY = 1 - Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    }

    const onPointerLeave = () => {
      pointerActive = false
    }

    const onPointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null
      if (targetEl?.closest('button')) return
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0) return
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      if (cursorEnabled && e.pointerType === 'mouse') {
        pointerActive = true
        pointerX = nx
      } else {
        pointerActive = false
      }
      pulseX = nx
      pulse = 1
    }

    redrawRef.current = () => {
      draw(0)
    }

    if (cursorEnabled) {
      wrap.addEventListener('pointermove', onPointerMove)
      wrap.addEventListener('pointerleave', onPointerLeave)
      wrap.addEventListener('pointercancel', onPointerLeave)
    }
    wrap.addEventListener('pointerdown', onPointerDown)

    return () => {
      redrawRef.current = null
      pulseTriggerRef.current = null
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (cursorEnabled) {
        wrap.removeEventListener('pointermove', onPointerMove)
        wrap.removeEventListener('pointerleave', onPointerLeave)
        wrap.removeEventListener('pointercancel', onPointerLeave)
      }
      wrap.removeEventListener('pointerdown', onPointerDown)
    }
  }, [active, inView, reducedMotion, cursorEnabled])

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-[3px] border border-ink/12 bg-obsidian/65 p-1">
          {(['ambient', 'breakbeat', 'sub'] as const).map((key) => {
            const selected = cadence === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => setCadence(key)}
                className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] px-3 font-sans text-xs font-medium transition-colors duration-150 ${
                  selected ? 'bg-ink text-base' : 'text-muted hover:text-ink'
                }`}
              >
                {MUSIC_CADENCE_PARAMS[key].label}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => pulseTriggerRef.current?.()}
          className="min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-[3px] border border-ink/18 bg-obsidian/70 px-4 font-sans text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/70 hover:text-accent"
        >
          Pulse
        </button>
      </div>

      <div
        ref={wrapRef}
        data-testid="scene-surface-music"
        className={`relative h-[165px] w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)] sm:h-[210px] md:h-[250px] ${
          cursorEnabled ? 'cursor-crosshair' : ''
        }`}
      >
        <canvas ref={canvasRef} aria-hidden="true" className="h-full w-full" />
      </div>
    </div>
  )
}

export function MusicScene({ scene, active, reducedMotion, cursorEnabled }: SceneComponentProps) {
  const { palette } = scene
  return (
    <div className="relative w-full">
      <SceneGiantTitle scene={scene} />

      <div data-scene-layer="mid" className="relative z-10 flex w-full flex-col gap-5 sm:gap-6">
        <div className="grid w-full grid-cols-1 items-end gap-4 border-b border-ink/10 pb-4 md:grid-cols-12 md:gap-10 md:pb-5">
          <div className="min-w-0 md:col-span-5">
            <SceneIndexLabel label={palette.indexLabel} className="mb-2.5" />

            <SceneHeading heading={scene.heading} />
          </div>

          <div className="min-w-0 md:col-span-7">
            <div data-scene-copy className="max-w-[48ch] space-y-3 will-change-transform">
              <p className="text-pretty font-sans text-sm leading-[1.7] text-muted sm:text-[1.03125rem]">
                {scene.copy}
              </p>
              <DottedItemsLine items={scene.items} />
            </div>
            <p
              data-scene-hint
              className="mt-3 font-sans text-xs tracking-wide text-muted will-change-transform"
            >
              {palette.hint}
            </p>
          </div>
        </div>

        <div data-scene-surface className="w-full will-change-transform">
          <MusicSurface active={active} reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
        </div>
      </div>
    </div>
  )
}
