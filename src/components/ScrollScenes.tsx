import { useGSAP } from '@gsap/react'
import { type MutableRefObject, useCallback, useEffect, useRef, useState } from 'react'
import { pixelPhotos } from 'virtual:pixel-gallery'
import { gsap, ScrollTrigger } from '../lib/gsap'
import { getLenis } from '../lib/lenis'
import {
  computeSceneFieldMorph,
  createSceneField,
  dampSceneProgress,
  interpolateSceneGradient,
  SCENE_PALETTES,
  type SceneFieldPalette,
  type SceneFieldRenderer,
} from '../lib/sceneField'
import {
  computeMagneticSceneSnapTarget,
  computeMusicBarLevel,
  computeTouchDirectionalSceneSnapTarget,
  HERO_CANVAS_CONFIG,
  mixRgb,
  seedCodingNodes,
  type CodingNodeSeed,
} from '../utils/canvasMath'
import {
  computeScenePinDistance,
  detectTouchOrCoarseDevice,
  resolveSceneScrollContainerHeight,
  SCENE_HOLD_DURATION,
} from '../utils/scrollHeader'
import { useCursorInteractionsEnabled } from '../utils/useCursorInteractions'

interface SceneSpec {
  id: 'tech' | 'gaming' | 'music' | 'photography'
  heading: string
  copy: string
  items: readonly string[]
  palette: SceneFieldPalette
}

const SCENES: readonly SceneSpec[] = [
  {
    id: 'tech',
    heading: 'tech',
    copy: "I don't really code. I build PCs, tweak hardware, and use AI to put cool things together. (this whole website is fully vibe coded ;))",
    items: ['custom PCs', 'hardware', 'AI builds'],
    palette: SCENE_PALETTES[0],
  },
  {
    id: 'gaming',
    heading: 'gaming',
    copy: 'Late night lobbies, co-op chaos, and story games when they actually grab me.',
    items: [
      'Fortnite',
      'CS2',
      'Watch Dogs 2',
      'Phasmophobia',
      'Escape the Backrooms',
      'Roblox',
      'Stray',
    ],
    palette: SCENE_PALETTES[1],
  },
  {
    id: 'music',
    heading: 'music',
    copy: 'Whatever sounds good really. Lots of breakcore and jungle, atmospheric udie-style tracks, puresnow, and other chill stuff.',
    items: ['breakcore', 'jungle', 'puresnow', 'udiennx', 'chill'],
    palette: SCENE_PALETTES[2],
  },
  {
    id: 'photography',
    heading: 'photography',
    copy: 'Anything that looks cool. Portraits, empty streets, cars, night walks, and long exposures.',
    items: ['portraits', 'streets', 'cars', 'night', 'long exposure'],
    palette: SCENE_PALETTES[3],
  },
] as const

function SceneFieldBackdrop({
  targetProgressRef,
  activeIndex,
  reducedMotion,
}: {
  targetProgressRef: MutableRefObject<number>
  activeIndex: number
  reducedMotion: boolean
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const washRef = useRef<HTMLDivElement>(null)
  const [webglReady, setWebglReady] = useState(true)

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    const wash = washRef.current
    if (!wrap || !canvas) return
    let renderer: SceneFieldRenderer | null = null
    let rafId = 0
    let isVisible = true
    let renderedProgress = targetProgressRef.current
    let lastWashCss = ''
    const startTime = performance.now()
    let lastTime = startTime

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect()
      const scale = Math.min(1, 840 / Math.max(1, rect.width, rect.height))
      const w = Math.max(1, Math.round(rect.width * scale))
      const h = Math.max(1, Math.round(rect.height * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
    }

    const drawCurrent = (nowTime: number) => {
      const dt = Math.max(0, (nowTime - lastTime) / 1000)
      lastTime = nowTime
      renderedProgress = reducedMotion
        ? targetProgressRef.current
        : dampSceneProgress(renderedProgress, targetProgressRef.current, dt, 7.5)
      const elapsedSec = reducedMotion ? 1.4 : (nowTime - startTime) / 1000
      const morph = computeSceneFieldMorph(
        renderedProgress,
        SCENES.length,
        SCENE_HOLD_DURATION,
      )

      if (renderer) {
        renderer.draw(elapsedSec, morph)
      }

      if (wash) {
        const grad = interpolateSceneGradient(
          renderedProgress,
          SCENES.length,
          SCENE_HOLD_DURATION,
        )
        if (grad.cssBackground !== lastWashCss) {
          lastWashCss = grad.cssBackground
          wash.style.backgroundImage = grad.cssBackground
        }
      }
    }

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const startLoop = () => {
      if (reducedMotion || !isVisible || rafId !== 0) return
      lastTime = performance.now()
      const loop = (nowTime: number) => {
        if (!isVisible) {
          rafId = 0
          return
        }
        drawCurrent(nowTime)
        rafId = window.requestAnimationFrame(loop)
      }
      rafId = window.requestAnimationFrame(loop)
    }

    const initField = () => {
      try {
        renderer?.dispose()
        renderer = createSceneField(canvas)
        if (!renderer) {
          setWebglReady(false)
          drawCurrent(performance.now())
          startLoop()
          return
        }
        setWebglReady(true)
        syncSize()
        drawCurrent(performance.now())
        startLoop()
      } catch {
        renderer = null
        setWebglReady(false)
        drawCurrent(performance.now())
        startLoop()
      }
    }

    const onContextLost = (e: Event) => {
      e.preventDefault()
      renderer = null
      setWebglReady(false)
    }

    const onContextRestored = () => {
      initField()
    }

    initField()
    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)

    const io = new IntersectionObserver(
      (entries) => {
        const nextVisible = entries[0]?.isIntersecting ?? false
        if (nextVisible && !isVisible) {
          isVisible = true
          renderedProgress = targetProgressRef.current
          drawCurrent(performance.now())
          startLoop()
        } else if (!nextVisible && isVisible) {
          isVisible = false
          stopLoop()
        }
      },
      { threshold: 0.01 },
    )
    io.observe(wrap)

    const ro = new ResizeObserver(() => {
      syncSize()
      drawCurrent(performance.now())
    })
    ro.observe(canvas)

    return () => {
      stopLoop()
      io.disconnect()
      ro.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      renderer?.dispose()
      renderer = null
    }
  }, [reducedMotion, targetProgressRef])

  const initialGradient = interpolateSceneGradient(
    activeIndex / (SCENES.length - 1 + SCENE_HOLD_DURATION),
    SCENES.length,
    SCENE_HOLD_DURATION,
  )

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      data-testid="scene-field-backdrop"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full ${webglReady ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={washRef}
        className={`absolute inset-0 transition-opacity duration-300 ${
          webglReady ? 'opacity-80' : 'opacity-100'
        }`}
        style={{
          backgroundImage: initialGradient.cssBackground,
        }}
      />
    </div>
  )
}

function DottedItemsLine({ items }: { items: readonly string[] }) {
  return (
    <p
      className="font-display text-xs font-bold leading-relaxed tracking-[0.03em] text-ink/90 sm:text-[0.875rem]"
      style={{ fontVariationSettings: '"wght" 700' }}
    >
      {items.map((item, idx) => (
        <span key={item}>
          {idx > 0 && (
            <span aria-hidden="true" className="mx-1.5 text-accent">
              ·
            </span>
          )}
          <span>{item}</span>
        </span>
      ))}
    </p>
  )
}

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
  const [inView, setInView] = useState(true)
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

      // Advance active signal waves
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

      // Draw faint architectural reference grid inside hardware stage
      const step = 32
      ctx.fillStyle = 'rgba(244, 244, 240, 0.08)'
      for (let gx = step; gx < width; gx += step) {
        for (let gy = step; gy < height; gy += step) {
          ctx.fillRect(gx - 0.5, gy - 0.5, 1, 1)
        }
      }

      // Draw traces (orthogonal PCB traces in signal mode, thermal lattice in thermal mode)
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

        // Traveling signal packets when a trace is energized or a wave is active
        if (!reducedMotion && currentMode === 'signal' && (strength > 0.34 || waves.length > 0 && strength > 0.18)) {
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

      // Draw expanding wave rings
      for (let w = 0; w < waves.length; w += 1) {
        const wave = waves[w]
        ctx.strokeStyle = `rgba(215, 25, 33, ${wave.alpha * 0.45})`
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Draw hardware pins / thermal nodes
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
      if (reducedMotion || !active || !inView) return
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
      // Snap wave origin to nearest bus node for crisp hardware routing feel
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

    if (cursorEnabled) {
      wrap.addEventListener('pointermove', onPointerMove)
      wrap.addEventListener('pointerleave', onPointerLeave)
    }
    wrap.addEventListener('pointerdown', onPointerDown)

    return () => {
      redrawRef.current = null
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ro.disconnect()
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
                selected
                  ? 'bg-ink text-base'
                  : 'text-muted hover:text-ink'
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

type GamingMode = 'targets' | 'free'

interface ArenaTarget {
  anchorX: number
  anchorY: number
  orbitRx: number
  orbitRy: number
  speed: number
  phase: number
  radius: number
  x: number
  y: number
  respawnDelay: number
  spawnScale: number
}

interface ArenaSpark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  accent: boolean
}

interface ArenaShock {
  x: number
  y: number
  radius: number
  alpha: number
  hit: boolean
}

function GamingSurface({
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
  const [inView, setInView] = useState(true)
  const [mode, setMode] = useState<GamingMode>('targets')
  const modeRef = useRef<GamingMode>(mode)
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
    let reticleX = 0
    let reticleY = 0
    let aimX = 0
    let aimY = 0
    let pointerInside = false
    let recoil = 0
    let rafId = 0
    let lastTime = performance.now()
    const startTime = lastTime

    let targets: ArenaTarget[] = []
    const sparks: ArenaSpark[] = []
    const shocks: ArenaShock[] = []

    const seedTargets = () => {
      const configs = [
        { ax: 0.25, ay: 0.36, rx: 0.09, ry: 0.1, sp: 0.85, ph: 0.2, r: 15 },
        { ax: 0.72, ay: 0.46, rx: 0.09, ry: 0.08, sp: 1.05, ph: 2.1, r: 14 },
        { ax: 0.32, ay: 0.74, rx: 0.11, ry: 0.08, sp: 0.75, ph: 4.0, r: 16 },
        { ax: 0.71, ay: 0.74, rx: 0.09, ry: 0.09, sp: 1.15, ph: 5.4, r: 14 },
      ]
      targets = configs.map((cfg) => {
        const x = cfg.ax * width
        const y = cfg.ay * height
        return {
          anchorX: cfg.ax,
          anchorY: cfg.ay,
          orbitRx: cfg.rx,
          orbitRy: cfg.ry,
          speed: cfg.sp,
          phase: cfg.ph,
          radius: cfg.r,
          x,
          y,
          respawnDelay: 0,
          spawnScale: 1,
        }
      })
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (!pointerInside) {
        aimX = width * 0.5
        aimY = height * 0.5
        reticleX = aimX
        reticleY = aimY
      }
      seedTargets()
    }

    const renderFrame = (dt: number, elapsedSec: number) => {
      ctx.clearRect(0, 0, width, height)
      const cx = width * 0.5
      const cy = height * 0.5

      const targetX = pointerInside ? aimX : cx
      const targetY = pointerInside ? aimY : cy
      const followRate = reducedMotion ? 1 : Math.min(1, dt * 16)
      reticleX += (targetX - reticleX) * followRate
      reticleY += (targetY - reticleY) * followRate
      recoil = Math.max(0, recoil - dt * 4.5)

      const offsetX = reticleX - cx
      const offsetY = reticleY - cy

      // Parallax calibrated dot-matrix field
      const dotGap = 24
      const parX = (-offsetX * 0.14) % dotGap
      const parY = (-offsetY * 0.14) % dotGap
      ctx.fillStyle = 'rgba(244, 244, 240, 0.14)'
      for (let gx = parX - dotGap; gx < width + dotGap; gx += dotGap) {
        for (let gy = parY - dotGap; gy < height + dotGap; gy += dotGap) {
          ctx.fillRect(gx - 0.75, gy - 0.75, 1.5, 1.5)
        }
      }

      // Full-field calibration axes
      ctx.strokeStyle = 'rgba(244, 244, 240, 0.08)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx, 0)
      ctx.lineTo(cx, height)
      ctx.moveTo(0, cy)
      ctx.lineTo(width, cy)
      ctx.stroke()

      // Concentric calibrated rangefinder rings subtly breathing with offset & recoil
      const minDim = Math.min(width, height)
      const distNorm = Math.min(1, Math.hypot(offsetX, offsetY) / Math.max(1, minDim * 0.55))
      const outerRingR = minDim * (0.37 + distNorm * 0.04 + recoil * 0.04)
      const innerRingR = minDim * (0.2 + recoil * 0.025)

      ctx.strokeStyle =
        distNorm > 0.22 || recoil > 0.08
          ? 'rgba(215, 25, 33, 0.44)'
          : 'rgba(244, 244, 240, 0.15)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(cx - offsetX * 0.05, cy - offsetY * 0.05, outerRingR, 0, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = 'rgba(244, 244, 240, 0.1)'
      ctx.beginPath()
      ctx.arc(cx - offsetX * 0.03, cy - offsetY * 0.03, innerRingR, 0, Math.PI * 2)
      ctx.stroke()

      // Active targets
      let lockedTarget: ArenaTarget | null = null
      if (modeRef.current === 'targets') {
        for (let i = 0; i < targets.length; i += 1) {
          const tgt = targets[i]
          if (tgt.respawnDelay > 0) {
            tgt.respawnDelay = Math.max(0, tgt.respawnDelay - dt)
            if (tgt.respawnDelay === 0) {
              tgt.phase += 1.7
              tgt.spawnScale = 0.25
            }
            continue
          }
          tgt.spawnScale = Math.min(1, tgt.spawnScale + dt * 4.5)
          const tMove = reducedMotion ? 0 : elapsedSec * tgt.speed + tgt.phase
          tgt.x = tgt.anchorX * width + Math.cos(tMove) * tgt.orbitRx * width
          tgt.y = tgt.anchorY * height + Math.sin(tMove * 1.15) * tgt.orbitRy * height

          const dToReticle = Math.hypot(tgt.x - reticleX, tgt.y - reticleY)
          const isLocked = pointerInside && dToReticle <= tgt.radius + 14
          if (isLocked) lockedTarget = tgt

          const r = tgt.radius * tgt.spawnScale
          ctx.save()
          ctx.translate(tgt.x, tgt.y)

          // Diamond tactical target + lock brackets
          ctx.strokeStyle = isLocked
            ? 'rgba(215, 25, 33, 0.92)'
            : 'rgba(244, 244, 240, 0.42)'
          ctx.lineWidth = isLocked ? 1.5 : 1.1
          ctx.beginPath()
          ctx.moveTo(0, -r)
          ctx.lineTo(r, 0)
          ctx.lineTo(0, r)
          ctx.lineTo(-r, 0)
          ctx.closePath()
          ctx.stroke()

          ctx.fillStyle = isLocked
            ? 'rgba(215, 25, 33, 0.9)'
            : 'rgba(244, 244, 240, 0.65)'
          ctx.beginPath()
          ctx.arc(0, 0, 2.2, 0, Math.PI * 2)
          ctx.fill()

          if (isLocked) {
            ctx.strokeStyle = 'rgba(244, 244, 240, 0.72)'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.arc(0, 0, r + 6, 0, Math.PI * 2)
            ctx.stroke()
          }
          ctx.restore()
        }
      }

      // Expanding click shockwaves
      for (let i = shocks.length - 1; i >= 0; i -= 1) {
        const sh = shocks[i]
        sh.radius += dt * (sh.hit ? 190 : 140)
        sh.alpha = Math.max(0, sh.alpha - dt * 2.6)
        if (sh.alpha <= 0.01) {
          shocks.splice(i, 1)
          continue
        }
        ctx.strokeStyle = sh.hit
          ? `rgba(215, 25, 33, ${sh.alpha})`
          : `rgba(244, 244, 240, ${sh.alpha * 0.65})`
        ctx.lineWidth = sh.hit ? 1.6 : 1.1
        ctx.beginPath()
        ctx.arc(sh.x, sh.y, sh.radius, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Impact sparks
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i]
        sp.life += dt
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1)
          continue
        }
        sp.x += sp.vx * dt
        sp.y += sp.vy * dt
        sp.vx *= 0.92
        sp.vy *= 0.92
        const a = 1 - sp.life / sp.maxLife
        ctx.fillStyle = sp.accent
          ? `rgba(215, 25, 33, ${a})`
          : `rgba(244, 244, 240, ${a * 0.9})`
        ctx.beginPath()
        ctx.arc(sp.x, sp.y, 1.8, 0, Math.PI * 2)
        ctx.fill()
      }

      // Optical spring-lagged crosshair reticle
      const halfBox = (lockedTarget ? 21 : 25) + recoil * 8
      const bracketLen = 7
      ctx.save()
      ctx.translate(reticleX, reticleY)
      ctx.strokeStyle = lockedTarget
        ? 'rgba(215, 25, 33, 0.95)'
        : 'rgba(244, 244, 240, 0.85)'
      ctx.lineWidth = 1.4

      // Four crisp optical corner brackets
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const
      ctx.beginPath()
      for (const [sx, sy] of corners) {
        ctx.moveTo(sx * halfBox, sy * (halfBox - bracketLen))
        ctx.lineTo(sx * halfBox, sy * halfBox)
        ctx.lineTo(sx * (halfBox - bracketLen), sy * halfBox)
      }
      ctx.stroke()

      // Fine inner crosshair lines
      ctx.strokeStyle = 'rgba(244, 244, 240, 0.45)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(-11, 0)
      ctx.lineTo(-4, 0)
      ctx.moveTo(4, 0)
      ctx.lineTo(11, 0)
      ctx.moveTo(0, -11)
      ctx.lineTo(0, -4)
      ctx.moveTo(0, 4)
      ctx.lineTo(0, 11)
      ctx.stroke()

      ctx.fillStyle = 'rgb(215, 25, 33)'
      ctx.beginPath()
      ctx.arc(0, 0, lockedTarget ? 2.8 : 2.1, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    resize()
    renderFrame(0, 0)

    const ro = new ResizeObserver(() => {
      resize()
      renderFrame(0, 0)
    })
    ro.observe(canvas)

    const isSettledFreeAim = () => {
      if (modeRef.current === 'targets') return false
      if (pointerInside || shocks.length > 0 || sparks.length > 0 || recoil > 0.01) {
        return false
      }
      return (
        Math.hypot(reticleX - width * 0.5, reticleY - height * 0.5) < 0.5
      )
    }

    const tick = (nowTime: number) => {
      const dt = Math.min(0.05, Math.max(0, (nowTime - lastTime) / 1000))
      lastTime = nowTime
      renderFrame(dt, (nowTime - startTime) / 1000)
      if (isSettledFreeAim()) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const ensureRunning = () => {
      if (reducedMotion || !active || !inView) return
      if (rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    if (!reducedMotion && active && inView && modeRef.current === 'targets') {
      ensureRunning()
    }

    const spawnBurst = (x: number, y: number, hit: boolean) => {
      shocks.push({ x, y, radius: 6, alpha: 0.9, hit })
      const count = hit ? 14 : 6
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.25
        const speed = (hit ? 145 : 75) + (i % 3) * 35
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: hit ? 0.42 : 0.26,
          accent: hit ? i % 2 === 0 : i === 0,
        })
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      pointerInside = true
      aimX = Math.max(0, Math.min(width, e.clientX - rect.left))
      aimY = Math.max(0, Math.min(height, e.clientY - rect.top))
      if (reducedMotion) renderFrame(0, 0)
      else ensureRunning()
    }

    const onPointerLeave = () => {
      pointerInside = false
      if (reducedMotion) renderFrame(0, 0)
      else ensureRunning()
    }

    const onPointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null
      if (targetEl?.closest('button')) return
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const lx = Math.max(0, Math.min(width, e.clientX - rect.left))
      const ly = Math.max(0, Math.min(height, e.clientY - rect.top))
      pointerInside = cursorEnabled && e.pointerType === 'mouse'
      if (pointerInside) {
        aimX = lx
        aimY = ly
      } else {
        aimX = width * 0.5
        aimY = height * 0.5
      }
      recoil = 1

      let hitTarget = false
      if (modeRef.current === 'targets') {
        for (let i = 0; i < targets.length; i += 1) {
          const tgt = targets[i]
          if (tgt.respawnDelay > 0) continue
          if (Math.hypot(tgt.x - lx, tgt.y - ly) <= tgt.radius + 16) {
            tgt.respawnDelay = reducedMotion ? 0 : 0.72
            if (reducedMotion) tgt.phase += 1.6
            hitTarget = true
            break
          }
        }
      }

      spawnBurst(lx, ly, hitTarget)
      if (reducedMotion) {
        reticleX = pointerInside ? lx : width * 0.5
        reticleY = pointerInside ? ly : height * 0.5
        renderFrame(0, 0)
      } else {
        ensureRunning()
      }
    }

    redrawRef.current = () => {
      renderFrame(0, 0)
      if (modeRef.current === 'targets') ensureRunning()
    }

    if (cursorEnabled) {
      wrap.addEventListener('pointermove', onPointerMove)
      wrap.addEventListener('pointerleave', onPointerLeave)
      wrap.addEventListener('pointercancel', onPointerLeave)
    }
    wrap.addEventListener('pointerdown', onPointerDown)

    return () => {
      redrawRef.current = null
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ro.disconnect()
      if (cursorEnabled) {
        wrap.removeEventListener('pointermove', onPointerMove)
        wrap.removeEventListener('pointerleave', onPointerLeave)
        wrap.removeEventListener('pointercancel', onPointerLeave)
      }
      wrap.removeEventListener('pointerdown', onPointerDown)
    }
  }, [active, inView, reducedMotion, cursorEnabled])

  return (
    <div
      ref={wrapRef}
      data-testid="scene-surface-gaming"
      className="relative h-[210px] w-full select-none overflow-hidden rounded-[3px] border border-ink/12 bg-obsidian/55 sm:h-[260px] md:h-[390px]"
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`h-full w-full ${cursorEnabled ? 'cursor-crosshair' : ''}`}
      />

      <div className="pointer-events-auto absolute top-3 right-3 z-10 flex items-center gap-1 rounded-[3px] border border-ink/12 bg-base/85 p-1">
        {(
          [
            { id: 'targets', label: 'Targets' },
            { id: 'free', label: 'Free Aim' },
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

      // Phase-locked harmonic waveform spline weaving over the bar peaks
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

      // Shockwave ellipse on pulse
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

    if (reducedMotion || !active) {
      return () => {
        pulseTriggerRef.current = null
        ro.disconnect()
      }
    }

    const tick = (nowTime: number) => {
      const dt = Math.min(0.05, Math.max(0, (nowTime - lastTime) / 1000))
      lastTime = nowTime
      draw(dt)
      rafId = window.requestAnimationFrame(tick)
    }

    lastTime = performance.now()
    rafId = window.requestAnimationFrame(tick)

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
      if (cursorEnabled) {
        wrap.removeEventListener('pointermove', onPointerMove)
        wrap.removeEventListener('pointerleave', onPointerLeave)
        wrap.removeEventListener('pointercancel', onPointerLeave)
      }
      wrap.removeEventListener('pointerdown', onPointerDown)
    }
  }, [active, reducedMotion, cursorEnabled])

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

type GuideMode = 'thirds' | 'cross'
type ToneMode = 'natural' | 'mono' | 'warm'

function PhotographySurface({
  reducedMotion,
  cursorEnabled,
}: {
  reducedMotion: boolean
  cursorEnabled: boolean
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const reticleRef = useRef<HTMLDivElement>(null)
  const [imgBroken, setImgBroken] = useState(false)
  const [guideMode, setGuideMode] = useState<GuideMode>('thirds')
  const [toneMode, setToneMode] = useState<ToneMode>('mono')
  const [afFlash, setAfFlash] = useState(false)
  const afTimerRef = useRef<number>(0)
  const previewPhoto = pixelPhotos[0] ?? null

  const triggerAfLock = useCallback(() => {
    if (afTimerRef.current !== 0) window.clearTimeout(afTimerRef.current)
    setAfFlash(true)
    afTimerRef.current = window.setTimeout(() => {
      afTimerRef.current = 0
      setAfFlash(false)
    }, 320)
  }, [])

  useEffect(() => {
    return () => {
      if (afTimerRef.current !== 0) window.clearTimeout(afTimerRef.current)
    }
  }, [])

  useGSAP(
    () => {
      const stage = stageRef.current
      const outer = outerRef.current
      const inner = innerRef.current
      const reticle = reticleRef.current
      if (!stage || !outer || !inner || !reticle || reducedMotion || !cursorEnabled) {
        return
      }

      const outerX = gsap.quickTo(outer, 'x', { duration: 0.55, ease: 'power3.out' })
      const outerY = gsap.quickTo(outer, 'y', { duration: 0.55, ease: 'power3.out' })
      const innerX = gsap.quickTo(inner, 'x', { duration: 0.55, ease: 'power3.out' })
      const innerY = gsap.quickTo(inner, 'y', { duration: 0.55, ease: 'power3.out' })
      const reticleX = gsap.quickTo(reticle, 'x', { duration: 0.45, ease: 'power3.out' })
      const reticleY = gsap.quickTo(reticle, 'y', { duration: 0.45, ease: 'power3.out' })

      const onPointerMove = (e: PointerEvent) => {
        const rect = stage.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
        outerX(nx * -8)
        outerY(ny * -8)
        innerX(nx * -15)
        innerY(ny * -15)
        reticleX(nx * 24)
        reticleY(ny * 24)
      }

      const onPointerLeave = () => {
        outerX(0)
        outerY(0)
        innerX(0)
        innerY(0)
        reticleX(0)
        reticleY(0)
      }

      stage.addEventListener('pointermove', onPointerMove)
      stage.addEventListener('pointerleave', onPointerLeave)

      return () => {
        stage.removeEventListener('pointermove', onPointerMove)
        stage.removeEventListener('pointerleave', onPointerLeave)
        gsap.set([outer, inner, reticle], { clearProps: 'x,y' })
      }
    },
    { scope: stageRef, dependencies: [reducedMotion, cursorEnabled] },
  )

  const lensReadout = previewPhoto?.specs
    ? previewPhoto.specs.split(' · ').slice(0, 2).join(' · ')
    : '24mm · f/1.9'

  const imgToneClass =
    toneMode === 'mono'
      ? 'opacity-35 grayscale group-hover:opacity-50'
      : toneMode === 'warm'
        ? 'opacity-45 sepia-[0.38] contrast-110 group-hover:opacity-60'
        : 'opacity-42 grayscale-0 group-hover:opacity-58'

  return (
    <div data-testid="scene-surface-photography" className="flex w-full flex-col gap-2.5">
      {/* Sibling viewfinder controls bar above the optical frame (never nested inside <a>) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 rounded-[3px] border border-ink/14 bg-obsidian/70 p-1">
          {(
            [
              { id: 'thirds', label: 'Thirds' },
              { id: 'cross', label: 'Cross' },
            ] as const
          ).map((g) => {
            const selected = guideMode === g.id
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setGuideMode(g.id)
                  triggerAfLock()
                }}
                className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] px-2.5 font-sans text-[11px] font-medium transition-colors duration-150 sm:px-3 sm:text-xs ${
                  selected ? 'bg-ink text-base' : 'text-muted hover:text-ink'
                }`}
              >
                {g.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1 rounded-[3px] border border-ink/14 bg-obsidian/70 p-1">
          {(
            [
              { id: 'natural', label: 'Natural' },
              { id: 'mono', label: 'Mono' },
              { id: 'warm', label: 'Warm' },
            ] as const
          ).map((t) => {
            const selected = toneMode === t.id
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setToneMode(t.id)
                  triggerAfLock()
                }}
                className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] px-2.5 font-sans text-[11px] font-medium transition-colors duration-150 sm:px-3 sm:text-xs ${
                  selected ? 'bg-ink text-base' : 'text-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      <div
        ref={stageRef}
        className="group relative h-[195px] w-full overflow-hidden rounded-[3px] border border-ink/16 bg-obsidian/85 transition-colors duration-200 hover:border-ink/30 sm:h-[250px] md:h-[345px]"
      >
        {/* Interactive gallery entry covering the viewfinder body */}
        <a
          href="#photos"
          aria-label="Open the photo gallery"
          onClick={() => triggerAfLock()}
          className={`absolute inset-0 z-10 block focus-visible:outline-none ${
            cursorEnabled ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
        >
          {previewPhoto && !imgBroken ? (
            <img
              src={previewPhoto.src}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-all duration-500 ${imgToneClass} ${
                reducedMotion ? '' : 'group-hover:scale-[1.02]'
              }`}
            />
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-surface via-obsidian to-base"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/95 via-base/35 to-base/65"
          />
        </a>

        {/* Optical viewfinder guides */}
        {guideMode === 'thirds' ? (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-5 left-1/3 z-10 w-px bg-ink/15"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-5 left-2/3 z-10 w-px bg-ink/15"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-1/3 z-10 h-px bg-ink/15"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-2/3 z-10 h-px bg-ink/15"
            />
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-5 left-1/2 z-10 w-px bg-ink/18"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-1/2 z-10 h-px bg-ink/18"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/14 sm:h-36 sm:w-36"
            />
          </>
        )}

        <div
          ref={outerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 z-10 rounded-[2px] border border-ink/18 sm:inset-5"
        />
        <div
          ref={innerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-9 z-10 rounded-[2px] border border-ink/12 sm:inset-11"
        />

        <div
          ref={reticleRef}
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-1/2 z-10 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border transition-transform duration-200 sm:h-24 sm:w-24 ${
            afFlash ? 'scale-90 border-accent' : 'scale-100 border-accent/85'
          }`}
        >
          <span className="absolute left-1/2 top-3 bottom-3 w-px -translate-x-1/2 bg-ink/60" />
          <span className="absolute top-1/2 left-3 right-3 h-px -translate-y-1/2 bg-ink/60" />
        </div>

        <div className="pointer-events-none absolute inset-x-5 bottom-3 z-20 flex items-center justify-between">
          <span className="font-display text-xs tabular-nums tracking-wider text-ink/90">
            {lensReadout}
          </span>
          <a
            href="#photos"
            className="pointer-events-auto inline-flex min-h-[40px] items-center font-sans text-xs font-medium text-ink transition-transform duration-200 hover:translate-x-0.5 hover:text-accent"
          >
            Photos →
          </a>
        </div>
      </div>
    </div>
  )
}

function SceneBody({
  scene,
  active,
  reducedMotion,
  cursorEnabled,
}: {
  scene: SceneSpec
  active: boolean
  reducedMotion: boolean
  cursorEnabled: boolean
}) {
  const { palette } = scene

  if (scene.id === 'tech') {
    return (
      <div className="grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10">
        <div className="min-w-0 lg:col-span-5 md:col-span-5">
          <div data-scene-index className="mb-3 flex items-center gap-3 will-change-transform">
            <span
              className="font-display text-xs font-bold tabular-nums tracking-[0.16em] text-accent"
              style={{ fontVariationSettings: '"wght" 700' }}
            >
              {palette.indexLabel}
            </span>
            <span aria-hidden="true" className="h-px w-8 bg-ink/25" />
          </div>

          <h2
            data-scene-heading
            className="font-display text-[clamp(2.5rem,5.4vw,4.85rem)] leading-[0.88] tracking-tight text-ink will-change-transform"
          >
            {scene.heading}
          </h2>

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
            className="mt-4 font-sans text-xs tracking-wide text-muted/80 will-change-transform sm:mt-6"
          >
            {palette.hint}
          </p>
        </div>

        <div data-scene-surface className="min-w-0 will-change-transform md:col-span-7">
          <TechSurface active={active} reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
        </div>
      </div>
    )
  }

  if (scene.id === 'gaming') {
    return (
      <div className="grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10 lg:gap-14">
        <div
          data-scene-surface
          className="order-2 min-w-0 will-change-transform md:order-1 md:col-span-7"
        >
          <GamingSurface active={active} reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
        </div>

        <div className="order-1 min-w-0 md:order-2 md:col-span-5">
          <div data-scene-index className="mb-3 flex items-center gap-3 will-change-transform">
            <span
              className="font-display text-xs font-bold tabular-nums tracking-[0.16em] text-accent"
              style={{ fontVariationSettings: '"wght" 700' }}
            >
              {palette.indexLabel}
            </span>
            <span aria-hidden="true" className="h-px w-8 bg-ink/25" />
          </div>

          <h2
            data-scene-heading
            className="font-display text-[clamp(2.5rem,5.4vw,4.85rem)] leading-[0.88] tracking-tight text-ink will-change-transform"
          >
            {scene.heading}
          </h2>

          <div
            data-scene-copy
            className="mt-4 max-w-[38ch] space-y-4 will-change-transform sm:mt-5"
          >
            <p className="text-pretty font-sans text-sm leading-[1.7] text-muted sm:text-[1.03125rem]">
              {scene.copy}
            </p>
            <ul
              aria-label="Games in rotation"
              className="grid grid-cols-2 gap-x-6 gap-y-1.5 font-sans text-xs text-ink/90 sm:text-[13px]"
            >
              {scene.items.map((game) => (
                <li key={game} className="truncate">
                  {game}
                </li>
              ))}
            </ul>
          </div>

          <p
            data-scene-hint
            className="mt-4 font-sans text-xs tracking-wide text-muted/80 will-change-transform sm:mt-6"
          >
            {palette.hint}
          </p>
        </div>
      </div>
    )
  }

  if (scene.id === 'music') {
    return (
      <div className="flex w-full flex-col gap-5 sm:gap-6">
        <div className="grid w-full grid-cols-1 items-end gap-4 border-b border-ink/10 pb-4 md:grid-cols-12 md:gap-10 md:pb-5">
          <div className="min-w-0 md:col-span-5">
            <div data-scene-index className="mb-2.5 flex items-center gap-3 will-change-transform">
              <span
                className="font-display text-xs font-bold tabular-nums tracking-[0.16em] text-accent"
                style={{ fontVariationSettings: '"wght" 700' }}
              >
                {palette.indexLabel}
              </span>
              <span aria-hidden="true" className="h-px w-8 bg-ink/25" />
            </div>

            <h2
              data-scene-heading
              className="font-display text-[clamp(2.5rem,5.4vw,4.85rem)] leading-[0.88] tracking-tight text-ink will-change-transform"
            >
              {scene.heading}
            </h2>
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
              className="mt-3 font-sans text-xs tracking-wide text-muted/80 will-change-transform"
            >
              {palette.hint}
            </p>
          </div>
        </div>

        <div data-scene-surface className="w-full will-change-transform">
          <MusicSurface active={active} reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
        </div>
      </div>
    )
  }

  return (
    <div className="grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10 lg:gap-12">
      <div className="min-w-0 md:col-span-6">
        <div data-scene-index className="mb-3 flex items-center gap-3 will-change-transform">
          <span
            className="font-display text-xs font-bold tabular-nums tracking-[0.16em] text-accent"
            style={{ fontVariationSettings: '"wght" 700' }}
          >
            {palette.indexLabel}
          </span>
          <span aria-hidden="true" className="h-px w-8 bg-ink/25" />
        </div>

        <h2
          data-scene-heading
          className="font-display text-[clamp(2.15rem,3.95vw,3.55rem)] leading-[0.9] tracking-tight text-ink will-change-transform"
        >
          {scene.heading}
        </h2>

        <div
          data-scene-copy
          className="mt-4 max-w-[42ch] space-y-4 will-change-transform sm:mt-5"
        >
          <p className="text-pretty font-sans text-sm leading-[1.7] text-muted sm:text-[1.03125rem]">
            {scene.copy}
          </p>
          <DottedItemsLine items={scene.items} />
        </div>

        <div data-scene-hint className="mt-5 will-change-transform sm:mt-6">
          <a
            href="#photos"
            className="inline-flex min-h-10 items-center justify-center rounded-[3px] border border-ink/22 bg-obsidian/60 px-5 font-sans text-xs font-medium tracking-wide text-ink transition-colors duration-150 hover:border-accent/70 hover:text-accent"
          >
            {palette.hint} →
          </a>
        </div>
      </div>

      <div data-scene-surface className="min-w-0 will-change-transform md:col-span-6">
        <PhotographySurface reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
      </div>
    </div>
  )
}

export function ScrollScenes() {
  const sectionRef = useRef<HTMLElement>(null)
  const sceneRefs = useRef<(HTMLDivElement | null)[]>([])
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null)
  const targetProgressRef = useRef(0)
  const isMagneticSnappingRef = useRef(false)
  const isTouchingRef = useRef(false)
  const gestureStartScrollYRef = useRef(0)
  const lastInputTypeRef = useRef<'touch' | 'wheel'>(
    detectTouchOrCoarseDevice() ? 'touch' : 'wheel',
  )
  const scheduleMagneticCheckRef = useRef<(() => void) | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const cursorEnabled = useCursorInteractionsEnabled()
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() =>
    detectTouchOrCoarseDevice(),
  )
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const coarseMql = window.matchMedia('(pointer: coarse)')
    let orientTimerId = 0

    const syncInputCapabilities = () => {
      const nextTouch = detectTouchOrCoarseDevice()
      setIsTouchDevice((prev) => {
        if (prev !== nextTouch) {
          lastInputTypeRef.current = nextTouch ? 'touch' : 'wheel'
        }
        return nextTouch
      })
    }

    const onOrientationChange = () => {
      syncInputCapabilities()
      if (orientTimerId !== 0) window.clearTimeout(orientTimerId)
      orientTimerId = window.setTimeout(() => {
        orientTimerId = 0
        ScrollTrigger.refresh()
      }, 150)
    }

    syncInputCapabilities()
    coarseMql.addEventListener('change', syncInputCapabilities)
    window.addEventListener('resize', syncInputCapabilities, { passive: true })
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })

    return () => {
      if (orientTimerId !== 0) window.clearTimeout(orientTimerId)
      coarseMql.removeEventListener('change', syncInputCapabilities)
      window.removeEventListener('resize', syncInputCapabilities)
      window.removeEventListener('orientationchange', onOrientationChange)
    }
  }, [])

  const scrollToScene = useCallback((index: number) => {
    const st = scrollTriggerRef.current
    if (!st) return
    const slices = SCENES.length - 1
    const total = slices + SCENE_HOLD_DURATION
    const clampedIndex = Math.max(0, Math.min(slices, index))
    const targetY = Math.round(st.start + (st.end - st.start) * (clampedIndex / total))

    const lenis = getLenis()
    isMagneticSnappingRef.current = true
    gestureStartScrollYRef.current = targetY
    if (lenis) {
      lenis.scrollTo(targetY, {
        duration: 0.5,
        easing: (t) => 1 - Math.pow(1 - t, 3),
        onComplete: () => {
          isMagneticSnappingRef.current = false
          gestureStartScrollYRef.current = targetY
        },
      })
    } else {
      window.scrollTo({ top: targetY, behavior: 'smooth' })
      window.setTimeout(() => {
        isMagneticSnappingRef.current = false
        gestureStartScrollYRef.current = targetY
      }, 450)
    }
  }, [])

  useGSAP(
    () => {
      const section = sectionRef.current
      if (!section || reducedMotion) return

      const sceneEls = sceneRefs.current.filter(
        (el): el is HTMLDivElement => el !== null,
      )
      if (sceneEls.length !== SCENES.length) return

      const indexEls = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-index]'),
      )
      const headings = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-heading]'),
      )
      const copies = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-copy]'),
      )
      const hints = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-hint]'),
      )
      const surfaces = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-surface]'),
      )

      const slices = SCENES.length - 1
      const hold = SCENE_HOLD_DURATION
      const total = slices + hold

      gsap.set(sceneEls, { autoAlpha: 0, y: 0 })
      gsap.set(sceneEls[0], { autoAlpha: 1, y: 0 })
      gsap.set([...indexEls, ...headings, ...copies, ...hints, ...surfaces].filter(Boolean), {
        y: 0,
      })

      const getStableViewportHeight = () =>
        resolveSceneScrollContainerHeight(section.clientHeight, window.innerHeight)

      const tl = gsap.timeline({
        defaults: { ease: 'none', duration: 1 },
        scrollTrigger: {
          id: 'scroll-scenes',
          trigger: section,
          start: 'top top',
          end: () =>
            `+=${computeScenePinDistance(
              SCENES.length,
              getStableViewportHeight(),
              isTouchDevice,
            )}`,
          pin: true,
          scrub: 0.25,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            targetProgressRef.current = self.progress
            const next = Math.min(slices, Math.floor(self.progress * total + 0.42))
            setActiveIndex((prev) => (prev === next ? prev : next))
            scheduleMagneticCheckRef.current?.()
          },
        },
      })

      scrollTriggerRef.current = tl.scrollTrigger ?? null

      for (let i = 0; i < slices; i += 1) {
        const outIdx = indexEls[i]
        const outHeading = headings[i]
        const outCopy = copies[i]
        const outHint = hints[i]
        const outSurface = surfaces[i]
        const inIdx = indexEls[i + 1]
        const inHeading = headings[i + 1]
        const inCopy = copies[i + 1]
        const inHint = hints[i + 1]
        const inSurface = surfaces[i + 1]

        if (outIdx) tl.to(outIdx, { y: -14, duration: 0.22 }, i)
        if (outHeading) tl.to(outHeading, { y: -12, duration: 0.22 }, i)
        if (outCopy) tl.to(outCopy, { y: -8, duration: 0.22 }, i)
        if (outHint) tl.to(outHint, { y: -6, duration: 0.22 }, i)
        if (outSurface) tl.to(outSurface, { y: -4, duration: 0.22 }, i)

        tl.to(
          sceneEls[i],
          { autoAlpha: 0, duration: 0.36, ease: 'power2.in' },
          i + 0.22,
        )
        if (outIdx) tl.to(outIdx, { y: -40, duration: 0.36, ease: 'power2.in' }, i + 0.22)
        if (outHeading) {
          tl.to(outHeading, { y: -36, duration: 0.36, ease: 'power2.in' }, i + 0.22)
        }
        if (outCopy) {
          tl.to(outCopy, { y: -24, duration: 0.36, ease: 'power2.in' }, i + 0.22)
        }
        if (outHint) {
          tl.to(outHint, { y: -18, duration: 0.36, ease: 'power2.in' }, i + 0.22)
        }
        if (outSurface) {
          tl.to(outSurface, { y: -14, duration: 0.36, ease: 'power2.in' }, i + 0.22)
        }

        tl.fromTo(
          sceneEls[i + 1],
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.36, ease: 'power2.out' },
          i + 0.58,
        )
        if (inIdx) {
          tl.fromTo(inIdx, { y: 40 }, { y: 4, duration: 0.36, ease: 'power2.out' }, i + 0.58)
          tl.to(inIdx, { y: 0, duration: 0.06, ease: 'power2.out' }, i + 0.94)
        }
        if (inHeading) {
          tl.fromTo(
            inHeading,
            { y: 36 },
            { y: 4, duration: 0.36, ease: 'power2.out' },
            i + 0.58,
          )
          tl.to(inHeading, { y: 0, duration: 0.06, ease: 'power2.out' }, i + 0.94)
        }
        if (inCopy) {
          tl.fromTo(
            inCopy,
            { y: 24 },
            { y: 2, duration: 0.36, ease: 'power2.out' },
            i + 0.58,
          )
          tl.to(inCopy, { y: 0, duration: 0.06, ease: 'power2.out' }, i + 0.94)
        }
        if (inHint) {
          tl.fromTo(inHint, { y: 18 }, { y: 2, duration: 0.36, ease: 'power2.out' }, i + 0.58)
          tl.to(inHint, { y: 0, duration: 0.06, ease: 'power2.out' }, i + 0.94)
        }
        if (inSurface) {
          tl.fromTo(
            inSurface,
            { y: 14 },
            { y: 1, duration: 0.36, ease: 'power2.out' },
            i + 0.58,
          )
          tl.to(inSurface, { y: 0, duration: 0.06, ease: 'power2.out' }, i + 0.94)
        }
      }

      tl.to({}, { duration: hold }, slices)

      let snapTimerId = 0
      let fallbackTween: gsap.core.Tween | null = null

      const clearSnapTimer = () => {
        if (snapTimerId !== 0) {
          window.clearTimeout(snapTimerId)
          snapTimerId = 0
        }
      }

      const cancelActiveSnap = () => {
        clearSnapTimer()
        if (fallbackTween) {
          fallbackTween.kill()
          fallbackTween = null
        }
        isMagneticSnappingRef.current = false
      }

      const runMagneticCheck = () => {
        const st = tl.scrollTrigger
        if (!st || isMagneticSnappingRef.current || isTouchingRef.current) return

        const lenis = getLenis()
        if (lenis && Math.abs(lenis.velocity) > 0.35) {
          snapTimerId = window.setTimeout(runMagneticCheck, 90)
          return
        }

        const currentY = lenis ? lenis.scroll : window.scrollY
        const stableVh = getStableViewportHeight()
        const useTouchDirectional =
          isTouchDevice && lastInputTypeRef.current === 'touch'

        const targetY = useTouchDirectional
          ? computeTouchDirectionalSceneSnapTarget({
              scrollY: currentY,
              gestureStartScrollY: gestureStartScrollYRef.current,
              start: st.start,
              end: st.end,
              viewportHeight: stableVh,
              sceneCount: SCENES.length,
              holdDuration: hold,
            })
          : computeMagneticSceneSnapTarget({
              scrollY: currentY,
              start: st.start,
              end: st.end,
              viewportHeight: stableVh,
              sceneCount: SCENES.length,
              holdDuration: hold,
            })

        if (targetY === null) {
          gestureStartScrollYRef.current = currentY
          return
        }

        isMagneticSnappingRef.current = true
        const snapDuration = useTouchDirectional ? 0.38 : 0.42
        if (lenis) {
          lenis.scrollTo(targetY, {
            duration: snapDuration,
            easing: (t) => 1 - Math.pow(1 - t, 3),
            lock: false,
            onComplete: () => {
              isMagneticSnappingRef.current = false
              gestureStartScrollYRef.current = targetY
            },
          })
        } else {
          const proxy = { y: window.scrollY }
          fallbackTween = gsap.to(proxy, {
            y: targetY,
            duration: snapDuration,
            ease: 'power3.out',
            onUpdate: () => {
              window.scrollTo(0, proxy.y)
            },
            onComplete: () => {
              isMagneticSnappingRef.current = false
              gestureStartScrollYRef.current = targetY
              fallbackTween = null
            },
          })
        }
      }

      const scheduleMagneticCheck = () => {
        if (isMagneticSnappingRef.current || isTouchingRef.current) return
        clearSnapTimer()
        const delayMs =
          isTouchDevice && lastInputTypeRef.current === 'touch' ? 115 : 130
        snapTimerId = window.setTimeout(runMagneticCheck, delayMs)
      }
      scheduleMagneticCheckRef.current = scheduleMagneticCheck

      const onWheelStart = () => {
        lastInputTypeRef.current = 'wheel'
        cancelActiveSnap()
      }

      const onTouchStart = () => {
        lastInputTypeRef.current = 'touch'
        isTouchingRef.current = true
        cancelActiveSnap()
        const lenis = getLenis()
        gestureStartScrollYRef.current = lenis ? lenis.scroll : window.scrollY
      }

      const onTouchEnd = () => {
        isTouchingRef.current = false
        scheduleMagneticCheck()
      }

      window.addEventListener('scroll', scheduleMagneticCheck, { passive: true })
      window.addEventListener('wheel', onWheelStart, { passive: true })
      window.addEventListener('touchstart', onTouchStart, { passive: true })
      window.addEventListener('touchend', onTouchEnd, { passive: true })
      window.addEventListener('touchcancel', onTouchEnd, { passive: true })

      return () => {
        clearSnapTimer()
        fallbackTween?.kill()
        scheduleMagneticCheckRef.current = null
        isTouchingRef.current = false
        window.removeEventListener('scroll', scheduleMagneticCheck)
        window.removeEventListener('wheel', onWheelStart)
        window.removeEventListener('touchstart', onTouchStart)
        window.removeEventListener('touchend', onTouchEnd)
        window.removeEventListener('touchcancel', onTouchEnd)
        scrollTriggerRef.current = null
        isMagneticSnappingRef.current = false
        tl.scrollTrigger?.kill()
        tl.kill()
        gsap.set([...indexEls, ...headings, ...copies, ...hints, ...surfaces].filter(Boolean), {
          clearProps: 'y',
        })
      }
    },
    { scope: sectionRef, dependencies: [reducedMotion, isTouchDevice] },
  )

  if (reducedMotion) {
    const slices = SCENES.length - 1
    const total = slices + SCENE_HOLD_DURATION
    return (
      <div id="scenes" className="bg-base">
        {SCENES.map((scene, index) => {
          const grad = interpolateSceneGradient(
            index / total,
            SCENES.length,
            SCENE_HOLD_DURATION,
          )
          return (
            <section
              key={scene.id}
              data-reduced-scene={scene.id}
              className="relative mx-auto w-full max-w-6xl border-t border-line px-6 py-16 md:px-12 md:py-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: grad.cssBackground,
                }}
              />
              <div className="relative z-10">
                <SceneBody scene={scene} active reducedMotion cursorEnabled={cursorEnabled} />
              </div>
            </section>
          )
        })}
      </div>
    )
  }

  return (
    <section
      id="scenes"
      ref={sectionRef}
      data-testid="scroll-scenes"
      data-cursor-enabled={cursorEnabled ? 'true' : 'false'}
      data-active-scene={SCENES[activeIndex]?.id ?? 'tech'}
      className="relative h-svh w-full overflow-hidden border-t border-line bg-base"
    >
      <SceneFieldBackdrop
        targetProgressRef={targetProgressRef}
        activeIndex={activeIndex}
        reducedMotion={false}
      />

      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-6 pt-16 pb-4 md:px-12 md:pt-20 md:pb-6">
        <div
          role="tablist"
          aria-label="Scenes"
          className="relative z-20 flex shrink-0 items-center justify-between border-b border-ink/10 pb-0"
        >
          <div className="flex items-center gap-5 sm:gap-8">
            {SCENES.map((scene, index) => {
              const isActive = index === activeIndex
              return (
                <button
                  key={scene.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Jump to ${scene.heading} scene`}
                  onClick={() => scrollToScene(index)}
                  className={`group relative flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap py-2 font-sans text-xs tracking-wide transition-colors duration-200 ${
                    isActive ? 'text-ink' : 'text-muted/85 hover:text-ink'
                  }`}
                >
                  <span
                    className={`font-display tabular-nums transition-colors ${
                      isActive ? 'text-accent' : 'text-muted/85 group-hover:text-ink'
                    }`}
                  >
                    {scene.palette.indexLabel}
                  </span>
                  <span className="hidden sm:inline">{scene.heading}</span>
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 -bottom-px h-px transition-all duration-200 ${
                      isActive
                        ? 'scale-x-100 bg-accent opacity-100'
                        : 'scale-x-0 bg-ink/40 opacity-0 group-hover:scale-x-100 group-hover:opacity-60'
                    }`}
                  />
                </button>
              )
            })}
          </div>

          <span className="hidden font-display text-xs tabular-nums tracking-[0.08em] text-muted/85 sm:inline">
            {SCENES[activeIndex]?.palette.indexLabel ?? '01'} / 04
          </span>
        </div>

        <div className="relative min-h-0 flex-1 w-full">
          {SCENES.map((scene, index) => (
            <div
              key={scene.id}
              ref={(el) => {
                sceneRefs.current[index] = el
              }}
              aria-hidden={index !== activeIndex}
              className={`absolute inset-0 flex items-center ${
                index === activeIndex ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <SceneBody
                scene={scene}
                active={index === activeIndex}
                reducedMotion={false}
                cursorEnabled={cursorEnabled}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
