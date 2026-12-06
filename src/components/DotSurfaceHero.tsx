import { useGSAP } from '@gsap/react'
import { useEffect, useRef, useState } from 'react'
import { socialLinks } from '../data/social'
import { gsap, SplitText } from '../lib/gsap'
import {
  computeDotSpacing,
  computeLiftRadius,
  computeMaxCornerDistance,
  computeRippleImpulse,
  HERO_CANVAS_CONFIG,
  mixRgb,
  projectPoint,
  type HeroRipple,
} from '../utils/canvasMath'
import { ConstantaWeather } from './ConstantaWeather'
import { LanyardPresence } from './LanyardPresence'
import { SocialGlassDock } from './SocialGlassDock'

interface CharacterMover {
  el: HTMLElement
  cx: number
  cy: number
  cw: number
  ch: number
  yTo: gsap.QuickToFunc
  wghtTo: gsap.QuickToFunc
}

export type IntroPhase = 'loading' | 'morphing' | 'done'

interface DotSurfaceHeroProps {
  introPhase?: IntroPhase
}

export function DotSurfaceHero({ introPhase = 'done' }: DotSurfaceHeroProps) {
  const rootRef = useRef<HTMLElement>(null)
  const bgWrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const titleWrapRef = useRef<HTMLDivElement>(null)
  const nameZeroRef = useRef<HTMLSpanElement>(null)
  const nameOneRef = useRef<HTMLSpanElement>(null)
  const copyRef = useRef<HTMLParagraphElement>(null)
  const ctaRef = useRef<HTMLDivElement>(null)
  const weatherWrapRef = useRef<HTMLDivElement>(null)

  const activeNameRef = useRef<0 | 1>(0)
  const introPhaseRef = useRef<IntroPhase>(introPhase)
  const cameFromIntroRef = useRef<boolean>(introPhase === 'loading')
  const shouldRevealHero = introPhase !== 'loading'

  useEffect(() => {
    introPhaseRef.current = introPhase
  }, [introPhase])

  const [activeName, setActiveName] = useState<0 | 1>(0)
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  const moversRef = useRef<[CharacterMover[], CharacterMover[]]>([[], []])

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  // Interactive 3D dot-matrix canvas
  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let spacing = 32
    let cols = 0
    let rows = 0
    let restXs: Float32Array = new Float32Array(0)
    let restYs: Float32Array = new Float32Array(0)
    let worldXs: Float32Array = new Float32Array(0)
    let worldYs: Float32Array = new Float32Array(0)

    let rotX = 0
    let rotY = 0
    let targetRotX = 0
    let targetRotY = 0
    let pointerActive = false
    let pointerX = 0
    let pointerY = 0

    const ripples: HeroRipple[] = []
    let rafId = 0
    let lastTime = performance.now()

    const rebuildGrid = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))

      const dpr = Math.min(HERO_CANVAS_CONFIG.MAX_DPR, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      spacing = computeDotSpacing(width, height)
      cols = Math.ceil((width * HERO_CANVAS_CONFIG.OVERSCAN) / spacing)
      rows = Math.ceil((height * HERO_CANVAS_CONFIG.OVERSCAN) / spacing)

      const total = cols * rows
      restXs = new Float32Array(total)
      restYs = new Float32Array(total)
      worldXs = new Float32Array(total)
      worldYs = new Float32Array(total)

      const cx = width / 2
      const cy = height / 2
      const baseScale = HERO_CANVAS_CONFIG.FOCAL / HERO_CANVAS_CONFIG.CAM_Z

      let idx = 0
      for (let r = 0; r < rows; r += 1) {
        const wy = (r - (rows - 1) / 2) * spacing
        for (let c = 0; c < cols; c += 1) {
          const wx = (c - (cols - 1) / 2) * spacing
          worldXs[idx] = wx
          worldYs[idx] = wy
          restXs[idx] = cx + wx * baseScale
          restYs[idx] = cy + wy * baseScale
          idx += 1
        }
      }
    }

    const drawFrame = (dt: number) => {
      ctx.clearRect(0, 0, width, height)

      const ease = 1 - Math.exp(-dt * HERO_CANVAS_CONFIG.ROT_EASE_RATE)
      rotX += (targetRotX - rotX) * ease
      rotY += (targetRotY - rotY) * ease

      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const ripple = ripples[i]
        ripple.age += dt
        const radius =
          ripple.age * HERO_CANVAS_CONFIG.RIPPLE_SPEED +
          HERO_CANVAS_CONFIG.RIPPLE_START_RADIUS
        if (radius > ripple.maxDist + 90) {
          ripples.splice(i, 1)
        }
      }

      const cosX = Math.cos(rotX)
      const sinX = Math.sin(rotX)
      const cosY = Math.cos(rotY)
      const sinY = Math.sin(rotY)
      const cx = width / 2
      const cy = height / 2
      const liftRadius = computeLiftRadius(width, height)

      const restRgb = HERO_CANVAS_CONFIG.REST_RGB
      ctx.fillStyle = `rgb(${restRgb[0]}, ${restRgb[1]}, ${restRgb[2]})`
      ctx.beginPath()

      const activeDots: { x: number; y: number; r: number; color: [number, number, number] }[] = []

      const count = worldXs.length
      for (let i = 0; i < count; i += 1) {
        const rx = restXs[i]
        const ry = restYs[i]

        let lift = 0
        let liftFactor = 0
        if (pointerActive) {
          const dist = Math.hypot(rx - pointerX, ry - pointerY)
          if (dist < liftRadius) {
            const falloff = 1 - dist / liftRadius
            liftFactor = falloff * falloff
            lift = HERO_CANVAS_CONFIG.MAX_POINTER_LIFT * liftFactor
          }
        }

        const impulse =
          ripples.length > 0 ? computeRippleImpulse(rx, ry, ripples) : 0
        const z =
          lift +
          Math.min(
            HERO_CANVAS_CONFIG.RIPPLE_HEIGHT,
            impulse * HERO_CANVAS_CONFIG.RIPPLE_HEIGHT,
          )

        const point = projectPoint(
          worldXs[i],
          worldYs[i],
          z,
          cx,
          cy,
          cosX,
          sinX,
          cosY,
          sinY,
        )

        if (
          point.x < -8 ||
          point.x > width + 8 ||
          point.y < -8 ||
          point.y > height + 8
        ) {
          continue
        }

        const dotRadius = Math.max(1, point.scale * 2)
        const rippleMix = Math.min(1, impulse * 0.95)

        if (liftFactor < 0.01 && rippleMix <= 0.01) {
          ctx.moveTo(point.x + dotRadius, point.y)
          ctx.arc(point.x, point.y, dotRadius, 0, HERO_CANVAS_CONFIG.TAU)
          continue
        }

        const baseColor = mixRgb(
          restRgb,
          HERO_CANVAS_CONFIG.INK_RGB,
          Math.min(1, liftFactor * 0.9),
        )
        const finalColor =
          rippleMix > 0.01
            ? mixRgb(baseColor, HERO_CANVAS_CONFIG.ACCENT_RGB, rippleMix)
            : baseColor

        activeDots.push({ x: point.x, y: point.y, r: dotRadius, color: finalColor })
      }

      ctx.fill()

      for (let i = 0; i < activeDots.length; i += 1) {
        const dot = activeDots[i]
        ctx.fillStyle = `rgb(${dot.color[0]}, ${dot.color[1]}, ${dot.color[2]})`
        ctx.beginPath()
        ctx.arc(dot.x, dot.y, dot.r, 0, HERO_CANVAS_CONFIG.TAU)
        ctx.fill()
      }
    }

    rebuildGrid()

    if (reducedMotion) {
      drawFrame(0)
      const observer = new ResizeObserver(() => {
        rebuildGrid()
        drawFrame(0)
      })
      observer.observe(canvas)
      return () => observer.disconnect()
    }

    const observer = new ResizeObserver(() => {
      rebuildGrid()
      drawFrame(0)
    })
    observer.observe(canvas)

    const isSettled = () =>
      ripples.length === 0 &&
      Math.abs(targetRotX - rotX) < 1e-4 &&
      Math.abs(targetRotY - rotY) < 1e-4

    const loop = (nowTime: number) => {
      const rawDt = (nowTime - lastTime) / 1000
      lastTime = nowTime
      const dt = Math.min(HERO_CANVAS_CONFIG.DELTA_CLAMP, Math.max(0, rawDt))
      drawFrame(dt)
      if (isSettled()) {
        rotX = targetRotX
        rotY = targetRotY
        drawFrame(0)
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(loop)
    }

    const ensureRunning = () => {
      if (rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(loop)
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const localX = event.clientX - rect.left
      const localY = event.clientY - rect.top
      pointerActive = true
      pointerX = localX
      pointerY = localY
      targetRotY = ((localX / rect.width) * 2 - 1) * 0.12
      targetRotX = -((localY / rect.height) * 2 - 1) * 0.1
      drawFrame(0)
      ensureRunning()
    }

    const onPointerLeave = () => {
      pointerActive = false
      targetRotX = 0
      targetRotY = 0
      drawFrame(0)
      ensureRunning()
    }

    const onPointerDown = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const localX = event.clientX - rect.left
      const localY = event.clientY - rect.top
      const maxDist = computeMaxCornerDistance(localX, localY, rect.width, rect.height)
      ripples.push({ x: localX, y: localY, age: 0, maxDist })
      if (ripples.length > HERO_CANVAS_CONFIG.MAX_RIPPLES) {
        ripples.shift()
      }
      ensureRunning()
    }

    root.addEventListener('pointermove', onPointerMove)
    root.addEventListener('pointerleave', onPointerLeave)
    root.addEventListener('pointerdown', onPointerDown)

    drawFrame(0)

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
      }
      observer.disconnect()
      root.removeEventListener('pointermove', onPointerMove)
      root.removeEventListener('pointerleave', onPointerLeave)
      root.removeEventListener('pointerdown', onPointerDown)
    }
  }, [reducedMotion])

  // Entrance timeline (waits for IntroLoader morph when active)
  useGSAP(
    () => {
      const canvas = canvasRef.current
      const titleWrap = titleWrapRef.current
      const copy = copyRef.current
      const cta = ctaRef.current
      const weatherWrap = weatherWrapRef.current

      if (!shouldRevealHero) {
        gsap.set([canvas, copy, cta, weatherWrap].filter(Boolean), {
          autoAlpha: 0,
        })
        if (titleWrap) {
          gsap.set(titleWrap, { autoAlpha: 1, y: 0 })
        }
        return
      }

      if (reducedMotion) {
        gsap.set([canvas, titleWrap, copy, cta, weatherWrap].filter(Boolean), {
          clearProps: 'opacity,visibility,transform',
        })
        return
      }

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      if (canvas) {
        tl.fromTo(
          canvas,
          { autoAlpha: 0, scale: 1.025 },
          { autoAlpha: 1, scale: 1, duration: 0.85 },
          0,
        )
      }
      if (titleWrap) {
        if (cameFromIntroRef.current) {
          gsap.set(titleWrap, { autoAlpha: 1, y: 0 })
        } else {
          tl.fromTo(
            titleWrap,
            { autoAlpha: 0, y: 18 },
            { autoAlpha: 1, y: 0, duration: 0.72 },
            0.12,
          )
        }
      }
      if (copy) {
        tl.fromTo(
          copy,
          { autoAlpha: 0, y: 12 },
          { autoAlpha: 1, y: 0, duration: 0.56 },
          0.27,
        )
      }
      if (weatherWrap) {
        tl.fromTo(
          weatherWrap,
          { autoAlpha: 0, y: 14 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.68,
            clearProps: 'transform',
          },
          0.32,
        )
      }
      if (cta) {
        tl.fromTo(
          cta,
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.5,
            clearProps: 'transform',
          },
          0.38,
        )
      }
    },
    { scope: rootRef, dependencies: [reducedMotion, shouldRevealHero] },
  )

  // Scroll-triggered background opacity and hue shift into ScrollScenes
  useGSAP(
    () => {
      const root = rootRef.current
      const bgWrap = bgWrapRef.current
      if (!root || !bgWrap) return

      if (reducedMotion) {
        gsap.set(bgWrap, { clearProps: 'opacity,filter' })
        gsap.set(root, { clearProps: 'backgroundColor' })
        return
      }

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          invalidateOnRefresh: true,
        },
      })

      tl.fromTo(
        bgWrap,
        { opacity: 1, filter: 'hue-rotate(0deg)' },
        { opacity: 0.22, filter: 'hue-rotate(-14deg)', ease: 'none' },
        0,
      ).fromTo(
        root,
        { backgroundColor: '#09090b' },
        { backgroundColor: '#140b0e', ease: 'none' },
        0,
      )

      return () => {
        tl.scrollTrigger?.kill()
        tl.kill()
        gsap.set(bgWrap, { clearProps: 'opacity,filter' })
        gsap.set(root, { clearProps: 'backgroundColor' })
      }
    },
    { scope: rootRef, dependencies: [reducedMotion] },
  )

  // Hero SplitText character repulsion
  useGSAP(
    () => {
      const root = rootRef.current
      const span0 = nameZeroRef.current
      const span1 = nameOneRef.current
      if (!root || !span0 || !span1) return

      let cancelled = false
      let split0: SplitText | null = null
      let split1: SplitText | null = null
      let onResize: (() => void) | null = null
      let onPointerMove: ((e: PointerEvent) => void) | null = null
      let onPointerLeave: (() => void) | null = null

      const resetMovers = () => {
        for (const group of moversRef.current) {
          for (const mover of group) {
            mover.yTo(0)
            mover.wghtTo(300)
          }
        }
      }

      const measure = () => {
        for (const group of moversRef.current) {
          for (const mover of group) {
            const rect = mover.el.getBoundingClientRect()
            mover.cx = rect.left + rect.width / 2
            mover.cy = rect.top + rect.height / 2
            mover.cw = Math.max(1, rect.width)
            mover.ch = Math.max(1, rect.height)
          }
        }
      }

      void document.fonts.ready.then(() => {
        if (cancelled) return

        split0 = new SplitText(span0, { type: 'chars' })
        split1 = new SplitText(span1, { type: 'chars' })

        const makeGroup = (chars: HTMLElement[]): CharacterMover[] =>
          chars.map((el) => {
            el.style.fontVariationSettings = '"wght" var(--wght, 300)'
            gsap.set(el, { '--wght': 300, y: 0 })
            const rect = el.getBoundingClientRect()
            return {
              el,
              cx: rect.left + rect.width / 2,
              cy: rect.top + rect.height / 2,
              cw: Math.max(1, rect.width),
              ch: Math.max(1, rect.height),
              yTo: gsap.quickTo(el, 'y', { duration: 0.22, ease: 'power3.out' }),
              wghtTo: gsap.quickTo(el, '--wght', {
                duration: 0.22,
                ease: 'power3.out',
              }),
            }
          })

        moversRef.current = [
          makeGroup(split0.chars as HTMLElement[]),
          makeGroup(split1.chars as HTMLElement[]),
        ]
        measure()

        if (reducedMotion) return

        onResize = () => measure()
        onPointerMove = (event: PointerEvent) => {
          if (introPhaseRef.current !== 'done') return
          const activeGroup = moversRef.current[activeNameRef.current]
          for (const mover of activeGroup) {
            const dx = event.clientX - mover.cx
            const dy = event.clientY - mover.cy
            if (Math.abs(dx) > mover.cw * 0.65 || Math.abs(dy) > mover.ch * 0.55) {
              mover.yTo(0)
              mover.wghtTo(300)
              continue
            }
            const strength =
              1 - Math.min(1, Math.hypot(dx, dy) / (mover.cw * 0.9))
            mover.yTo(-24 * strength)
            mover.wghtTo(300 + 600 * strength)
          }
        }
        onPointerLeave = () => resetMovers()

        window.addEventListener('resize', onResize)
        root.addEventListener('pointermove', onPointerMove)
        root.addEventListener('pointerleave', onPointerLeave)
      })

      return () => {
        cancelled = true
        if (onResize) window.removeEventListener('resize', onResize)
        if (onPointerMove) root.removeEventListener('pointermove', onPointerMove)
        if (onPointerLeave) root.removeEventListener('pointerleave', onPointerLeave)
        moversRef.current = [[], []]
        split0?.revert()
        split1?.revert()
      }
    },
    { scope: rootRef, dependencies: [reducedMotion] },
  )

  const handleToggleName = () => {
    const next: 0 | 1 = activeNameRef.current === 0 ? 1 : 0
    activeNameRef.current = next
    setActiveName(next)

    const span0 = nameZeroRef.current
    const span1 = nameOneRef.current
    if (!span0 || !span1) return

    const shown = next === 0 ? span0 : span1
    const hidden = next === 0 ? span1 : span0

    gsap.killTweensOf([span0, span1])
    gsap.set(hidden, { opacity: 0, y: 0 })

    for (const group of moversRef.current) {
      for (const mover of group) {
        mover.yTo(0)
        mover.wghtTo(300)
      }
    }

    if (reducedMotion) {
      gsap.set(shown, { opacity: 1, y: 0 })
      return
    }

    gsap.fromTo(
      shown,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.22, ease: 'power2.out', overwrite: true },
    )
  }

  const spotifyEntry = socialLinks.find((link) => link.label === 'Spotify')
  const spotifyHref = spotifyEntry?.href ?? null

  return (
    <section
      ref={rootRef}
      className="relative flex min-h-svh w-full select-none items-center overflow-hidden bg-base"
    >
      <div
        ref={bgWrapRef}
        data-testid="hero-bg-layer"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <canvas
          ref={canvasRef}
          data-testid="hero-dot-canvas"
          aria-hidden="true"
          className="pointer-events-none h-full w-full"
        />
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-6 pt-20 pb-16 md:px-12 md:py-24 lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)] lg:gap-10">
        <div className="min-w-0">
          <div ref={titleWrapRef}>
            <h1 className="m-0">
              <button
                type="button"
                onClick={handleToggleName}
                aria-label={
                  activeName === 0
                    ? 'vix2powered, switch to slowframes'
                    : 'slowframes, switch to vix2powered'
                }
                className="grid cursor-pointer select-none text-left font-display text-[clamp(1.875rem,9.2vw,4.5rem)] leading-[0.9] tracking-tight text-ink lg:text-[clamp(3.25rem,4.9vw,6.25rem)]"
              >
                <span
                  ref={nameZeroRef}
                  data-hero-wordmark
                  aria-hidden={activeName !== 0}
                  className={`col-start-1 row-start-1 whitespace-nowrap ${
                    introPhase !== 'done' ? 'opacity-0' : ''
                  }`}
                >
                  vix2powered
                </span>
                <span
                  ref={nameOneRef}
                  aria-hidden={activeName !== 1}
                  className="col-start-1 row-start-1 whitespace-nowrap opacity-0"
                >
                  slowframes
                </span>
              </button>
            </h1>
          </div>

          <div ref={copyRef} className="mt-6 max-w-md space-y-2.5">
            <p className="font-sans text-[1rem] leading-relaxed text-ink/90">
              tech, gaming, music, photography
            </p>
            <p className="font-sans text-sm leading-relaxed text-muted">
              I build PCs, always messing around with AI to make cool stuff, and barely ever leave
              the house. Mostly online, playing games, or stepping out only when something
              looks worth taking a photo of.
            </p>
          </div>

          <div ref={ctaRef} className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#photos"
              className="inline-flex min-h-12 items-center justify-center rounded-card bg-ink px-6 font-sans text-sm font-medium text-base transition-colors duration-150 hover:bg-accent hover:text-ink"
            >
              Photos
            </a>

            {spotifyHref ? (
              <a
                href={spotifyHref}
                target="_blank"
                rel="noopener noreferrer"
                className="optical-glass optical-glass-interactive inline-flex min-h-12 items-center justify-center rounded-card px-6 font-sans text-sm font-medium text-ink"
              >
                Spotify playlist
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="optical-glass inline-flex min-h-12 cursor-not-allowed items-center justify-center rounded-card px-6 font-sans text-sm font-medium text-muted"
              >
                Spotify playlist
              </button>
            )}
          </div>
        </div>

        <div ref={weatherWrapRef} className="flex min-w-0 flex-col items-center gap-4">
          <SocialGlassDock />
          <div className="w-full">
            <ConstantaWeather />
          </div>
          <div className="w-full">
            <LanyardPresence />
          </div>
        </div>
      </div>
    </section>
  )
}
