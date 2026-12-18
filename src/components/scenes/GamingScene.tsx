import { useEffect, useRef, useState } from 'react'
import { type SceneComponentProps, SceneGiantTitle, SceneHeading, SceneIndexLabel } from './shared'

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
  const [inView, setInView] = useState(false)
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

      const dotGap = 24
      const parX = (-offsetX * 0.14) % dotGap
      const parY = (-offsetY * 0.14) % dotGap
      ctx.fillStyle = 'rgba(244, 244, 240, 0.14)'
      for (let gx = parX - dotGap; gx < width + dotGap; gx += dotGap) {
        for (let gy = parY - dotGap; gy < height + dotGap; gy += dotGap) {
          ctx.fillRect(gx - 0.75, gy - 0.75, 1.5, 1.5)
        }
      }

      ctx.strokeStyle = 'rgba(244, 244, 240, 0.08)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx, 0)
      ctx.lineTo(cx, height)
      ctx.moveTo(0, cy)
      ctx.lineTo(width, cy)
      ctx.stroke()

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

      const halfBox = (lockedTarget ? 21 : 25) + recoil * 8
      const bracketLen = 7
      ctx.save()
      ctx.translate(reticleX, reticleY)
      ctx.strokeStyle = lockedTarget
        ? 'rgba(215, 25, 33, 0.95)'
        : 'rgba(244, 244, 240, 0.85)'
      ctx.lineWidth = 1.4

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
      return Math.hypot(reticleX - width * 0.5, reticleY - height * 0.5) < 0.5
    }

    const tick = (nowTime: number) => {
      if (reducedMotion || !active || !inView || document.hidden) {
        rafId = 0
        return
      }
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
      if (reducedMotion || !active || !inView || document.hidden) return
      if (rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    if (!reducedMotion && active && inView && !document.hidden && modeRef.current === 'targets') {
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

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
      } else if (!isSettledFreeAim()) {
        ensureRunning()
      }
    }

    if (cursorEnabled) {
      wrap.addEventListener('pointermove', onPointerMove)
      wrap.addEventListener('pointerleave', onPointerLeave)
      wrap.addEventListener('pointercancel', onPointerLeave)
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

export function GamingScene({ scene, active, reducedMotion, cursorEnabled }: SceneComponentProps) {
  const { palette } = scene
  return (
    <div className="relative w-full">
      <SceneGiantTitle scene={scene} />

      <div
        data-scene-layer="mid"
        className="relative z-10 grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10 lg:gap-14"
      >
        <div
          data-scene-surface
          className="order-2 min-w-0 will-change-transform md:order-1 md:col-span-7"
        >
          <GamingSurface active={active} reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
        </div>

        <div className="order-1 min-w-0 md:order-2 md:col-span-5">
          <SceneIndexLabel label={palette.indexLabel} />

          <SceneHeading heading={scene.heading} />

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
            className="mt-4 font-sans text-xs tracking-wide text-muted will-change-transform sm:mt-6"
          >
            {palette.hint}
          </p>
        </div>
      </div>
    </div>
  )
}
