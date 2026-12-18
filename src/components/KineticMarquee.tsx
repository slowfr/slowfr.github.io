import { useEffect, useRef } from 'react'
import { MARQUEE_MOTION, useReducedMotion, useScrollVelocityRef } from '../lib/motion'

interface KineticMarqueeProps {
  items?: readonly string[]
  reverse?: boolean
}

const DEFAULT_ITEMS = ['coding', 'gaming', 'music', 'photography'] as const

export function KineticMarquee({
  items = DEFAULT_ITEMS,
  reverse = false,
}: KineticMarqueeProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  const velocityRef = useScrollVelocityRef()

  useEffect(() => {
    const wrap = wrapRef.current
    const track = trackRef.current
    if (!wrap || !track || reducedMotion) return

    let offsetPx = 0
    let halfWidth = 0
    let rafId = 0
    let isVisible = false
    let lastTime = performance.now()
    const baseDir = reverse ? -1 : 1

    const measure = () => {
      halfWidth = Math.max(1, track.scrollWidth / 2)
    }

    const tick = (now: number) => {
      if (!isVisible || document.hidden) {
        rafId = 0
        return
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      if (halfWidth <= 1) measure()
      const scrollBoost = velocityRef.current * MARQUEE_MOTION.velocityBoostPx
      const speedPx = MARQUEE_MOTION.baseSpeedPx * baseDir + scrollBoost * baseDir
      offsetPx = (offsetPx + speedPx * dt) % halfWidth
      if (offsetPx > 0) offsetPx -= halfWidth

      track.style.transform = `translate3d(${offsetPx.toFixed(1)}px, 0, 0)`
      rafId = window.requestAnimationFrame(tick)
    }

    const startLoop = () => {
      if (rafId !== 0 || !isVisible || document.hidden) return
      measure()
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? false
        if (isVisible) startLoop()
        else stopLoop()
      },
      { threshold: 0.01 },
    )
    io.observe(wrap)

    const ro = new ResizeObserver(() => measure())
    ro.observe(track)

    const onVis = () => {
      if (document.hidden) stopLoop()
      else startLoop()
    }
    document.addEventListener('visibilitychange', onVis)

    return () => {
      stopLoop()
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      track.style.transform = ''
    }
  }, [reducedMotion, reverse, velocityRef])

  if (reducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="overflow-hidden border-t border-line bg-base py-4 select-none"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-4 px-6 font-display text-lg tracking-wide text-muted md:px-12">
          {items.map((item, idx) => (
            <span key={item} className="inline-flex items-center gap-4">
              {idx > 0 && <span className="text-accent">·</span>}
              <span>{item}</span>
            </span>
          ))}
        </div>
      </div>
    )
  }

  const repeated = [...items, ...items, ...items, ...items]

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      data-testid="kinetic-marquee"
      className="overflow-hidden border-t border-line bg-base py-3.5 select-none sm:py-4"
    >
      <div
        ref={trackRef}
        className="flex w-max items-center will-change-transform"
      >
        {repeated.map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className="inline-flex shrink-0 items-center font-display text-[clamp(1.15rem,2.4vw,1.9rem)] leading-none tracking-[0.04em] text-ink/75"
          >
            <span className="px-4 sm:px-6">{item}</span>
            <span className="text-accent">·</span>
          </span>
        ))}
      </div>
    </div>
  )
}
