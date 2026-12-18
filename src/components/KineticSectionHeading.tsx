import { useGSAP } from '@gsap/react'
import { useEffect, useRef } from 'react'
import { gsap } from '../lib/gsap'
import {
  computeVelocitySkewDeg,
  MASKED_CHAR_TRAVEL,
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_STAGGER,
  SCENE_VELOCITY_CONFIG,
  splitChars,
  useReducedMotion,
  useScrollVelocityRef,
} from '../lib/motion'
import { useCursorInteractionsEnabled } from '../utils/useCursorInteractions'

interface KineticSectionHeadingProps {
  text: string
  className?: string
  testId?: string
}

export function KineticSectionHeading({
  text,
  className = '',
  testId,
}: KineticSectionHeadingProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const charsRef = useRef<HTMLElement[]>([])
  const reducedMotion = useReducedMotion()
  const cursorEnabled = useCursorInteractionsEnabled()
  const velocityRef = useScrollVelocityRef()

  useGSAP(
    () => {
      const wrap = wrapRef.current
      const heading = headingRef.current
      if (!wrap || !heading) return

      if (reducedMotion) {
        charsRef.current = []
        gsap.set(heading, { clearProps: 'opacity,transform,skewY' })
        return
      }

      const split = splitChars(heading, { mask: 'chars', aria: 'auto' })
      charsRef.current = split.chars

      const tween = gsap.fromTo(
        split.chars,
        { yPercent: MASKED_CHAR_TRAVEL.sectionEnterYPercent, rotation: 3, opacity: 0 },
        {
          yPercent: 0,
          rotation: 0,
          opacity: 1,
          stagger: MOTION_STAGGER.chars,
          duration: MOTION_DURATION.reveal,
          ease: MOTION_EASE.overshoot,
          scrollTrigger: {
            trigger: wrap,
            start: 'top 88%',
            once: true,
          },
        },
      )

      return () => {
        charsRef.current = []
        tween.scrollTrigger?.kill()
        tween.kill()
        split.revert()
      }
    },
    { scope: wrapRef, dependencies: [text, reducedMotion], revertOnUpdate: true },
  )

  // Velocity-coupled subtle skewY while scrolling through section
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap || reducedMotion) return

    let isVisible = false
    let rafId = 0
    let currentSkew = 0
    const skewTo = gsap.quickTo(wrap, 'skewY', { duration: 0.2, ease: 'power2.out' })

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const tick = () => {
      if (!isVisible || document.hidden) {
        if (Math.abs(currentSkew) > 0.01) {
          currentSkew = 0
          skewTo(0)
        }
        rafId = 0
        return
      }
      const nextSkew = computeVelocitySkewDeg(
        velocityRef.current,
        SCENE_VELOCITY_CONFIG.sectionHeadingMaxSkewDeg,
      )
      if (Math.abs(nextSkew - currentSkew) > 0.02 || Math.abs(nextSkew) > 0.02) {
        currentSkew = nextSkew
        skewTo(nextSkew)
        rafId = window.requestAnimationFrame(tick)
        return
      }
      if (currentSkew !== 0) {
        currentSkew = 0
        skewTo(0)
      }
      rafId = 0
    }

    const ensureLoop = () => {
      if (!isVisible || document.hidden || rafId !== 0) return
      rafId = window.requestAnimationFrame(tick)
    }

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? false
        if (isVisible && Math.abs(velocityRef.current) > 0.05) {
          ensureLoop()
        } else if (!isVisible) {
          stopLoop()
          if (currentSkew !== 0) {
            currentSkew = 0
            skewTo(0)
          }
        }
      },
      { threshold: 0.01 },
    )
    io.observe(wrap)

    const onScroll = () => {
      ensureLoop()
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop()
      } else if (isVisible && Math.abs(velocityRef.current) > 0.05) {
        ensureLoop()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      stopLoop()
      io.disconnect()
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('visibilitychange', onVisibility)
      gsap.set(wrap, { clearProps: 'skewY' })
    }
  }, [reducedMotion, velocityRef])

  // Desktop hover variable-font axis response (Doto wght 400..900 + ROND 0..100)
  useEffect(() => {
    const heading = headingRef.current
    if (!heading || reducedMotion || !cursorEnabled) return

    let rafId = 0
    let pointerX = 0
    let pointerActive = false
    let centers: number[] = []
    let rondLevels: number[] = []
    let lastWidth = heading.clientWidth

    const syncMetrics = () => {
      const els = charsRef.current
      centers = els.map((el) => {
        const rect = el.getBoundingClientRect()
        return rect.left + rect.width * 0.5
      })
      if (rondLevels.length !== els.length) {
        rondLevels = els.map(() => 0)
      }
    }

    const tick = () => {
      const els = charsRef.current
      if (els.length === 0) {
        rafId = 0
        return
      }
      if (centers.length !== els.length || heading.clientWidth !== lastWidth) {
        lastWidth = heading.clientWidth
        syncMetrics()
      }

      let anyMoving = false
      const radius = 150
      for (let i = 0; i < els.length; i += 1) {
        const dist = pointerActive ? Math.abs(centers[i] - pointerX) : radius
        const target = pointerActive && dist < radius ? Math.pow(1 - dist / radius, 1.4) : 0
        const next = rondLevels[i] + (target - rondLevels[i]) * 0.22
        rondLevels[i] = Math.abs(next - target) < 0.004 ? target : next
        if (Math.abs(rondLevels[i] - target) >= 0.004 || target > 0.004) {
          anyMoving = true
        }
        const level = rondLevels[i]
        const wght = Math.round(400 + level * 500)
        const rond = Math.round(level * 100)
        els[i].style.fontVariationSettings =
          level > 0.01 ? `"wght" ${wght}, "ROND" ${rond}` : ''
      }

      if (!anyMoving && !pointerActive) {
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const ensureRunning = () => {
      if (rafId === 0) {
        syncMetrics()
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointerX = e.clientX
      pointerActive = true
      ensureRunning()
    }

    const onPointerLeave = () => {
      pointerActive = false
      ensureRunning()
    }

    heading.addEventListener('pointermove', onPointerMove)
    heading.addEventListener('pointerleave', onPointerLeave)

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      heading.removeEventListener('pointermove', onPointerMove)
      heading.removeEventListener('pointerleave', onPointerLeave)
      for (const el of charsRef.current) {
        el.style.fontVariationSettings = ''
      }
    }
  }, [reducedMotion, cursorEnabled, text])

  return (
    <div
      ref={wrapRef}
      className="overflow-x-clip overflow-y-visible will-change-transform"
    >
      <h2
        ref={headingRef}
        data-testid={testId}
        className={`font-display text-[clamp(3.25rem,14vw,11.5rem)] leading-[0.84] pb-[0.18em] tracking-[0.015em] text-ink ${className}`}
      >
        {text}
      </h2>
    </div>
  )
}
