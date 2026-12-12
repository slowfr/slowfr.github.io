import { useGSAP } from '@gsap/react'
import { type MutableRefObject, useCallback, useEffect, useRef, useState } from 'react'
import { pixelPhotos } from 'virtual:pixel-gallery'
import { Draggable, gsap, ScrollTrigger } from '../lib/gsap'
import { getLenis } from '../lib/lenis'
import {
  computeSceneFieldMorph,
  createSceneField,
  dampSceneProgress,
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
  const [webglReady, setWebglReady] = useState(true)

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    let renderer: SceneFieldRenderer | null = null
    let rafId = 0
    let isVisible = true
    let renderedProgress = targetProgressRef.current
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
      if (!renderer) return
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
      renderer.draw(elapsedSec, morph)
    }

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const startLoop = () => {
      if (reducedMotion || !isVisible || !renderer || rafId !== 0) return
      lastTime = performance.now()
      const loop = (nowTime: number) => {
        if (!isVisible || !renderer) {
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
          return
        }
        setWebglReady(true)
        syncSize()
        drawCurrent(performance.now())
        startLoop()
      } catch {
        renderer = null
        setWebglReady(false)
      }
    }

    const onContextLost = (e: Event) => {
      e.preventDefault()
      renderer = null
      stopLoop()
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

  const fallbackPalette = SCENE_PALETTES[activeIndex] ?? SCENE_PALETTES[0]

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {!webglReady && (
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{
            background: `radial-gradient(65% 65% at 74% 48%, ${fallbackPalette.warm}24 0%, ${fallbackPalette.cool}20 42%, transparent 78%)`,
          }}
        />
      )}
      <canvas ref={canvasRef} className="block h-full w-full" />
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

function CodingSurface({
  active,
  reducedMotion,
}: {
  active: boolean
  reducedMotion: boolean
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [inView, setInView] = useState(true)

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
    let pointerX = -9999
    let pointerY = -9999
    let pointerActive = false
    let rafId = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      nodes = seedCodingNodes(width, height)
    }

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height)

      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i]
        let targetHeat = 0
        if (pointerActive) {
          const d = Math.hypot(node.x - pointerX, node.y - pointerY)
          if (d < 156) {
            targetHeat = 1 - d / 156
          }
        }
        node.heat += (targetHeat - node.heat) * (reducedMotion ? 1 : 0.16)
      }

      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i]
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j]
          const dist = Math.hypot(a.x - b.x, a.y - b.y)
          if (dist > 106) continue
          const strength = Math.max(a.heat, b.heat)
          const alpha = 0.2 + strength * 0.62
          ctx.strokeStyle =
            strength > 0.48
              ? `rgba(215, 25, 33, ${alpha})`
              : `rgba(244, 244, 240, ${alpha * 0.72})`
          ctx.lineWidth = strength > 0.48 ? 1.35 : 0.9
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(b.x, b.y)
          ctx.stroke()
        }
      }

      const restRgb = [104, 104, 114] as const
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i]
        const heatT = Math.min(1, Math.max(0, node.heat))
        const color =
          heatT > 0.48
            ? HERO_CANVAS_CONFIG.ACCENT_RGB
            : mixRgb(restRgb, HERO_CANVAS_CONFIG.INK_RGB, heatT / 0.48)
        const radius = 2.4 + heatT * 3.2
        ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`
        ctx.beginPath()
        ctx.arc(node.x, node.y, radius, 0, Math.PI * 2)
        ctx.fill()
      }

      if (pointerActive) {
        ctx.strokeStyle = 'rgba(215, 25, 33, 0.28)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(pointerX, pointerY, 24, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    resize()
    renderFrame()

    const ro = new ResizeObserver(() => {
      resize()
      renderFrame()
    })
    ro.observe(canvas)

    if (reducedMotion || !active || !inView) {
      return () => ro.disconnect()
    }

    const hasActiveHeat = () => {
      if (pointerActive) return true
      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].heat > 0.005) return true
      }
      return false
    }

    const tick = () => {
      renderFrame()
      if (!hasActiveHeat()) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const ensureRunning = () => {
      if (rafId !== 0) return
      rafId = window.requestAnimationFrame(tick)
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointerActive = true
      pointerX = e.clientX - rect.left
      pointerY = e.clientY - rect.top
      ensureRunning()
    }

    const onPointerLeave = () => {
      pointerActive = false
      ensureRunning()
    }

    wrap.addEventListener('pointermove', onPointerMove)
    wrap.addEventListener('pointerleave', onPointerLeave)

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ro.disconnect()
      wrap.removeEventListener('pointermove', onPointerMove)
      wrap.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [active, inView, reducedMotion])

  return (
    <div
      ref={wrapRef}
      data-testid="scene-surface-tech"
      className="relative h-[200px] w-full overflow-hidden [mask-image:radial-gradient(90%_86%_at_50%_50%,black_58%,transparent_100%)] sm:h-[260px] md:h-[390px]"
    >
      <canvas ref={canvasRef} aria-hidden="true" className="h-full w-full" />
    </div>
  )
}

function GamingSurface({ reducedMotion }: { reducedMotion: boolean }) {
  const cardRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const puckRef = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const card = cardRef.current
      const grid = gridRef.current
      const ring = ringRef.current
      const puck = puckRef.current
      if (!card || !grid || !ring || !puck) return

      const [draggable] = Draggable.create(puck, {
        type: 'x,y',
        bounds: card,
        onDrag() {
          gsap.set(grid, { x: this.x * -0.18, y: this.y * -0.18 })
          const dist = Math.hypot(this.x, this.y)
          gsap.set(ring, {
            scale: 1 + Math.min(0.28, dist / 240),
            borderColor:
              dist > 28 ? 'rgba(215, 25, 33, 0.5)' : 'rgba(244, 244, 240, 0.16)',
          })
        },
        onRelease() {
          if (reducedMotion) {
            gsap.set([puck, grid], { x: 0, y: 0 })
            gsap.set(ring, { scale: 1, clearProps: 'borderColor' })
            return
          }
          gsap.to(puck, {
            x: 0,
            y: 0,
            duration: 0.7,
            ease: 'back.out(1.4)',
            overwrite: true,
          })
          gsap.to(grid, {
            x: 0,
            y: 0,
            duration: 0.7,
            ease: 'power2.out',
            overwrite: true,
          })
          gsap.to(ring, {
            scale: 1,
            borderColor: 'rgba(244, 244, 240, 0.16)',
            duration: 0.55,
            ease: 'power2.out',
            overwrite: true,
          })
        },
      })

      return () => {
        draggable?.kill()
        gsap.killTweensOf([puck, grid, ring])
      }
    },
    { scope: cardRef, dependencies: [reducedMotion] },
  )

  return (
    <div
      ref={cardRef}
      data-testid="scene-surface-gaming"
      className="relative flex h-[200px] w-full select-none items-center justify-center overflow-hidden rounded-[3px] border border-ink/12 bg-obsidian/55 sm:h-[260px] md:h-[390px]"
    >
      <div
        ref={gridRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-16"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='1' fill='%23f4f4f0' fill-opacity='0.14'/%3E%3C/svg%3E")`,
          backgroundSize: '24px 24px',
        }}
      />

      {/* Full-field tactical axis lines */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/8"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ink/8"
      />

      {/* Calibrated origin target rings */}
      <div
        ref={ringRef}
        aria-hidden="true"
        className="pointer-events-none absolute h-44 w-44 rounded-full border border-ink/16 sm:h-52 sm:w-52"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-24 w-24 rounded-full border border-ink/10 sm:h-28 sm:w-28"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-accent/80"
      />

      <div
        ref={puckRef}
        role="presentation"
        className="relative flex h-14 w-14 cursor-grab items-center justify-center rounded-[3px] border border-ink/55 bg-base/95 active:cursor-grabbing sm:h-16 sm:w-16"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-[2px] border border-accent"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-2.5 bottom-2.5 w-px -translate-x-1/2 bg-ink/65"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 right-2.5 h-px -translate-y-1/2 bg-ink/65"
        />
      </div>
    </div>
  )
}

function MusicSurface({
  active,
  reducedMotion,
}: {
  active: boolean
  reducedMotion: boolean
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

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
      waveTime += dt
      pulse = Math.max(0, pulse - dt * 1.85)
      const targetHover = pointerActive ? 1 : 0
      hoverGain += (targetHover - hoverGain) * (dt === 0 ? 1 : Math.min(1, dt * 10))
      if (!pointerActive && hoverGain < 0.005) hoverGain = 0

      const cols = Math.max(28, Math.min(56, Math.round(width / 20)))
      const rows = 14
      const padX = 8
      const padY = 14
      const usableW = Math.max(1, width - padX * 2)
      const usableH = Math.max(1, height - padY * 2)
      const hasInteractivePeak = hoverGain > 0.06 || pulse > 0.04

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
        const level = baseLevel + (hoverLevel - baseLevel) * hoverGain
        const maxRow = Math.floor(level * (rows - 1))
        const x = padX + tCol * usableW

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
              : mixRgb([72, 72, 80], HERO_CANVAS_CONFIG.INK_RGB, 0.28 + tRow * 0.68)

          ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`
          ctx.beginPath()
          ctx.arc(x, y, 1.8 + tRow * 0.9, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    resize()
    draw(0)

    const ro = new ResizeObserver(() => {
      resize()
      draw(0)
    })
    ro.observe(canvas)

    if (reducedMotion || !active) {
      return () => ro.disconnect()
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
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0) return
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      if (e.pointerType === 'mouse') {
        pointerActive = true
        pointerX = nx
      } else {
        pointerActive = false
      }
      pulseX = nx
      pulse = 1
    }

    wrap.addEventListener('pointermove', onPointerMove)
    wrap.addEventListener('pointerleave', onPointerLeave)
    wrap.addEventListener('pointercancel', onPointerLeave)
    wrap.addEventListener('pointerdown', onPointerDown)

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ro.disconnect()
      wrap.removeEventListener('pointermove', onPointerMove)
      wrap.removeEventListener('pointerleave', onPointerLeave)
      wrap.removeEventListener('pointercancel', onPointerLeave)
      wrap.removeEventListener('pointerdown', onPointerDown)
    }
  }, [active, reducedMotion])

  return (
    <div
      ref={wrapRef}
      data-testid="scene-surface-music"
      className="relative h-[170px] w-full cursor-crosshair overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)] sm:h-[220px] md:h-[270px]"
    >
      <canvas ref={canvasRef} aria-hidden="true" className="h-full w-full" />
    </div>
  )
}

function PhotographySurface({ reducedMotion }: { reducedMotion: boolean }) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const reticleRef = useRef<HTMLDivElement>(null)
  const [imgBroken, setImgBroken] = useState(false)
  const previewPhoto = pixelPhotos[0] ?? null

  useGSAP(
    () => {
      const link = linkRef.current
      const outer = outerRef.current
      const inner = innerRef.current
      const reticle = reticleRef.current
      if (!link || !outer || !inner || !reticle || reducedMotion) return

      const outerX = gsap.quickTo(outer, 'x', { duration: 0.6, ease: 'power3.out' })
      const outerY = gsap.quickTo(outer, 'y', { duration: 0.6, ease: 'power3.out' })
      const innerX = gsap.quickTo(inner, 'x', { duration: 0.6, ease: 'power3.out' })
      const innerY = gsap.quickTo(inner, 'y', { duration: 0.6, ease: 'power3.out' })
      const reticleX = gsap.quickTo(reticle, 'x', { duration: 0.5, ease: 'power3.out' })
      const reticleY = gsap.quickTo(reticle, 'y', { duration: 0.5, ease: 'power3.out' })

      const onPointerMove = (e: PointerEvent) => {
        const rect = link.getBoundingClientRect()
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

      link.addEventListener('pointermove', onPointerMove)
      link.addEventListener('pointerleave', onPointerLeave)

      return () => {
        link.removeEventListener('pointermove', onPointerMove)
        link.removeEventListener('pointerleave', onPointerLeave)
        gsap.set([outer, inner, reticle], { clearProps: 'x,y' })
      }
    },
    { scope: linkRef, dependencies: [reducedMotion] },
  )

  const lensReadout = previewPhoto?.specs
    ? previewPhoto.specs.split(' · ').slice(0, 2).join(' · ')
    : '24mm · f/1.9'

  return (
    <a
      ref={linkRef}
      href="#photos"
      aria-label="Open the photo gallery"
      data-testid="scene-surface-photography"
      className="group relative block h-[210px] w-full overflow-hidden rounded-[3px] border border-ink/16 bg-obsidian/80 transition-colors duration-200 hover:border-ink/30 sm:h-[265px] md:h-[375px]"
    >
      {previewPhoto && !imgBroken && (
        <img
          src={previewPhoto.src}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setImgBroken(true)}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28 grayscale transition-all duration-500 group-hover:opacity-45 group-hover:grayscale-0 ${
            reducedMotion ? '' : 'group-hover:scale-[1.02]'
          }`}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/95 via-base/40 to-base/60"
      />

      {/* Rule of thirds viewfinder guides */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-6 left-1/3 w-px bg-ink/14"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-6 left-2/3 w-px bg-ink/14"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-1/3 h-px bg-ink/14"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-2/3 h-px bg-ink/14"
      />

      <div
        ref={outerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-5 rounded-[2px] border border-ink/18"
      />
      <div
        ref={innerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-11 rounded-[2px] border border-ink/12"
      />
      <div
        ref={reticleRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-accent/85 sm:h-24 sm:w-24"
      >
        <span className="absolute left-1/2 top-3 bottom-3 w-px -translate-x-1/2 bg-ink/55" />
        <span className="absolute top-1/2 left-3 right-3 h-px -translate-y-1/2 bg-ink/55" />
      </div>

      <div className="pointer-events-none absolute inset-x-6 bottom-4 flex items-center justify-between">
        <span className="font-display text-xs tabular-nums tracking-wider text-ink/90">
          {lensReadout}
        </span>
        <span className="font-sans text-xs font-medium text-ink transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-accent">
          Photos →
        </span>
      </div>
    </a>
  )
}

function SceneBody({
  scene,
  active,
  reducedMotion,
}: {
  scene: SceneSpec
  active: boolean
  reducedMotion: boolean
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
          <CodingSurface active={active} reducedMotion={reducedMotion} />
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
          <GamingSurface reducedMotion={reducedMotion} />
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
      <div className="flex w-full flex-col gap-5 sm:gap-7">
        <div className="grid w-full grid-cols-1 items-end gap-4 border-b border-ink/10 pb-5 md:grid-cols-12 md:gap-10 md:pb-6">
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
          <MusicSurface active={active} reducedMotion={reducedMotion} />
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
        <PhotographySurface reducedMotion={reducedMotion} />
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
    return (
      <div id="scenes" className="bg-base">
        {SCENES.map((scene) => (
          <section
            key={scene.id}
            data-reduced-scene={scene.id}
            className="relative mx-auto w-full max-w-6xl border-t border-line px-6 py-16 md:px-12 md:py-24"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(55% 65% at 76% 50%, ${scene.palette.warm}1c 0%, ${scene.palette.cool}14 48%, transparent 80%)`,
              }}
            />
            <div className="relative z-10">
              <SceneBody scene={scene} active reducedMotion />
            </div>
          </section>
        ))}
      </div>
    )
  }

  return (
    <section
      id="scenes"
      ref={sectionRef}
      data-testid="scroll-scenes"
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
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
