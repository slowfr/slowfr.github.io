import { useEffect, useRef, useState } from 'react'
import {
  HERO_CANVAS_CONFIG,
  mixRgb,
  seedCodingNodes,
  type CodingNodeSeed,
} from '../../utils/canvasMath'
import {
  DottedItemsLine,
  type SceneComponentProps,
  SceneGiantTitle,
  SceneHeading,
  SceneIndexLabel,
} from './shared'

type TechMode = 'signal' | 'thermal'

interface TechWave {
  x: number
  y: number
  radius: number
  maxRadius: number
  alpha: number
}

function TechSurface({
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
  const [mode, setMode] = useState<TechMode>('signal')
  const modeRef = useRef<TechMode>(mode)
  const redrawRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    modeRef.current = mode
    redrawRef.current?.()
  }, [mode])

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
    let nodes: CodingNodeSeed[] = []
    let edges: Array<{ a: number; b: number; dist: number; phase: number }> = []
    const waves: TechWave[] = []
    let pointerX = -9999
    let pointerY = -9999
    let pointerActive = false
    let rafId = 0
    let lastTime = performance.now()

    const rebuildEdges = () => {
      edges = []
      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i]
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j]
          const dist = Math.hypot(a.x - b.x, a.y - b.y)
          if (dist <= 112) {
            edges.push({ a: i, b: j, dist, phase: ((i * 7 + j * 13) % 100) / 100 })
          }
        }
      }
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      nodes = seedCodingNodes(width, height)
      rebuildEdges()
    }

    const renderFrame = (dt: number, elapsedSec: number) => {
      ctx.clearRect(0, 0, width, height)
      const currentMode = modeRef.current

      for (let w = waves.length - 1; w >= 0; w -= 1) {
        const wave = waves[w]
        wave.radius += dt * 310
        wave.alpha = Math.max(0, 1 - wave.radius / Math.max(1, wave.maxRadius))
        if (wave.alpha <= 0.01) {
          waves.splice(w, 1)
        }
      }

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i]
        let targetHeat = 0
        if (pointerActive) {
          const d = Math.hypot(node.x - pointerX, node.y - pointerY)
          const radius = currentMode === 'thermal' ? 185 : 152
          if (d < radius) {
            targetHeat = 1 - d / radius
          }
        }
        for (let w = 0; w < waves.length; w += 1) {
          const wave = waves[w]
          const ringDist = Math.abs(Math.hypot(node.x - wave.x, node.y - wave.y) - wave.radius)
          if (ringDist < 34) {
            targetHeat = Math.max(targetHeat, (1 - ringDist / 34) * wave.alpha * 1.15)
          }
        }
        node.heat += (Math.min(1, targetHeat) - node.heat) * (reducedMotion ? 1 : 0.18)
      }

      const step = 32
      ctx.fillStyle = 'rgba(244, 244, 240, 0.08)'
      for (let gx = step; gx < width; gx += step) {
        for (let gy = step; gy < height; gy += step) {
          ctx.fillRect(gx - 0.5, gy - 0.5, 1, 1)
        }
      }

      for (let e = 0; e < edges.length; e += 1) {
        const edge = edges[e]
        const a = nodes[edge.a]
        const b = nodes[edge.b]
        const strength = Math.max(a.heat, b.heat)
        const thermalBias = currentMode === 'thermal' ? (a.heat + b.heat) * 0.5 : strength
        const alpha = 0.15 + thermalBias * 0.68

        ctx.strokeStyle =
          thermalBias > 0.42
            ? `rgba(215, 25, 33, ${alpha})`
            : `rgba(244, 244, 240, ${alpha * 0.66})`
        ctx.lineWidth = thermalBias > 0.42 ? 1.45 : 0.9

        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        if (currentMode === 'signal') {
          const elbowX = (a.x + b.x) * 0.5
          ctx.lineTo(elbowX, a.y)
          ctx.lineTo(elbowX, b.y)
        }
        ctx.lineTo(b.x, b.y)
        ctx.stroke()

        if (
          !reducedMotion &&
          currentMode === 'signal' &&
          (strength > 0.34 || (waves.length > 0 && strength > 0.18))
        ) {
          const tPacket = (elapsedSec * 1.15 + edge.phase) % 1
          const elbowX = (a.x + b.x) * 0.5
          let px = b.x
          let py = b.y
          if (tPacket < 0.34) {
            const u = tPacket / 0.34
            px = a.x + (elbowX - a.x) * u
            py = a.y
          } else if (tPacket < 0.67) {
            const u = (tPacket - 0.34) / 0.33
            px = elbowX
            py = a.y + (b.y - a.y) * u
          } else {
            const u = (tPacket - 0.67) / 0.33
            px = elbowX + (b.x - elbowX) * u
            py = b.y
          }
          ctx.fillStyle = 'rgba(244, 244, 240, 0.92)'
          ctx.beginPath()
          ctx.arc(px, py, 1.9, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      for (let w = 0; w < waves.length; w += 1) {
        const wave = waves[w]
        ctx.strokeStyle = `rgba(215, 25, 33, ${wave.alpha * 0.45})`
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2)
        ctx.stroke()
      }

      const restRgb = [104, 104, 114] as const
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i]
        const heatT = Math.min(1, Math.max(0, node.heat))
        const color =
          heatT > 0.44
            ? HERO_CANVAS_CONFIG.ACCENT_RGB
            : mixRgb(restRgb, HERO_CANVAS_CONFIG.INK_RGB, heatT / 0.44)
        const radius = (currentMode === 'thermal' ? 2.8 : 2.3) + heatT * 3.1

        if (currentMode === 'thermal' && heatT > 0.14) {
          ctx.fillStyle = `rgba(215, 25, 33, ${heatT * 0.14})`
          ctx.beginPath()
          ctx.arc(node.x, node.y, radius * 3.4, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`
        ctx.beginPath()
        ctx.arc(node.x, node.y, radius, 0, Math.PI * 2)
        ctx.fill()

        if (heatT > 0.55) {
          ctx.strokeStyle = `rgba(244, 244, 240, ${heatT * 0.48})`
          ctx.lineWidth = 0.9
          ctx.beginPath()
          ctx.arc(node.x, node.y, radius + 3.5, 0, Math.PI * 2)
          ctx.stroke()
        }
      }

      if (pointerActive) {
        ctx.strokeStyle = 'rgba(215, 25, 33, 0.36)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(pointerX, pointerY, 22, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    resize()
    renderFrame(0, 0)

    const ro = new ResizeObserver(() => {
      resize()
      renderFrame(0, 0)
    })
    ro.observe(canvas)

    const hasActivity = () => {
      if (pointerActive || waves.length > 0) return true
      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].heat > 0.005) return true
      }
      return false
    }

    const startTime = performance.now()
    const tick = (nowTime: number) => {
      if (reducedMotion || !active || !inView || document.hidden) {
        rafId = 0
        return
      }
      const dt = Math.min(0.05, Math.max(0, (nowTime - lastTime) / 1000))
      lastTime = nowTime
      renderFrame(dt, (nowTime - startTime) / 1000)
      if (!hasActivity()) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const ensureRunning = () => {
      if (reducedMotion || !active || !inView || document.hidden) return
      if (rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    const spawnSignalWave = (x: number, y: number) => {
      if (reducedMotion) {
        pointerX = x
        pointerY = y
        pointerActive = true
        renderFrame(0, 0)
        return
      }
      let originX = x
      let originY = y
      let bestDist = 48
      for (let i = 0; i < nodes.length; i += 1) {
        const d = Math.hypot(nodes[i].x - x, nodes[i].y - y)
        if (d < bestDist) {
          bestDist = d
          originX = nodes[i].x
          originY = nodes[i].y
        }
      }
      waves.push({
        x: originX,
        y: originY,
        radius: 6,
        maxRadius: Math.max(width, height) * 0.72,
        alpha: 1,
      })
      if (waves.length > 5) waves.shift()
      ensureRunning()
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointerActive = true
      pointerX = e.clientX - rect.left
      pointerY = e.clientY - rect.top
      if (reducedMotion) renderFrame(0, 0)
      else ensureRunning()
    }

    const onPointerLeave = () => {
      pointerActive = false
      if (reducedMotion) renderFrame(0, 0)
      else ensureRunning()
    }

    const onPointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null
      if (targetEl?.closest('button')) return
      const rect = canvas.getBoundingClientRect()
      const lx = e.clientX - rect.left
      const ly = e.clientY - rect.top
      pointerX = lx
      pointerY = ly
      pointerActive = cursorEnabled && e.pointerType === 'mouse'
      spawnSignalWave(lx, ly)
    }

    redrawRef.current = () => {
      renderFrame(0, 0)
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
      } else if (hasActivity()) {
        ensureRunning()
      }
    }

    if (cursorEnabled) {
      wrap.addEventListener('pointermove', onPointerMove)
      wrap.addEventListener('pointerleave', onPointerLeave)
    }
    wrap.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      redrawRef.current = null
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (cursorEnabled) {
        wrap.removeEventListener('pointermove', onPointerMove)
        wrap.removeEventListener('pointerleave', onPointerLeave)
      }
      wrap.removeEventListener('pointerdown', onPointerDown)
    }
  }, [active, inView, reducedMotion, cursorEnabled])

  return (
    <div
      ref={wrapRef}
      data-testid="scene-surface-tech"
      className="relative h-[205px] w-full overflow-hidden rounded-[3px] border border-ink/12 bg-obsidian/55 sm:h-[260px] md:h-[390px]"
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`h-full w-full ${
          cursorEnabled ? 'cursor-crosshair' : ''
        } [mask-image:radial-gradient(92%_88%_at_50%_50%,black_62%,transparent_100%)]`}
      />

      <div className="pointer-events-auto absolute top-3 right-3 z-10 flex items-center gap-1 rounded-[3px] border border-ink/12 bg-base/85 p-1">
        {(
          [
            { id: 'signal', label: 'Signal Trace' },
            { id: 'thermal', label: 'Thermal Field' },
          ] as const
        ).map((opt) => {
          const selected = mode === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setMode(opt.id)}
              className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] px-3 font-sans text-xs font-medium transition-colors duration-150 ${
                selected ? 'bg-ink text-base' : 'text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function TechScene({ scene, active, reducedMotion, cursorEnabled }: SceneComponentProps) {
  const { palette } = scene
  return (
    <div className="relative w-full">
      <SceneGiantTitle scene={scene} />

      <div
        data-scene-layer="mid"
        className="relative z-10 grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10"
      >
        <div className="min-w-0 lg:col-span-5 md:col-span-5">
          <SceneIndexLabel label={palette.indexLabel} />

          <SceneHeading heading={scene.heading} />

          <div
            data-scene-copy
            className="mt-4 max-w-[38ch] space-y-4 text-pretty will-change-transform sm:mt-5"
          >
            <p className="font-sans text-sm leading-[1.7] text-muted sm:text-[1.03125rem]">
              {scene.copy}
            </p>
            <DottedItemsLine items={scene.items} />
          </div>

          <p
            data-scene-hint
            className="mt-4 font-sans text-xs tracking-wide text-muted will-change-transform sm:mt-6"
          >
            {palette.hint}
          </p>
        </div>

        <div data-scene-surface className="min-w-0 will-change-transform md:col-span-7">
          <TechSurface active={active} reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
        </div>
      </div>
    </div>
  )
}
