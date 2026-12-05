import { useCallback, useEffect, useState, type MouseEvent } from 'react'
import { ScrollTrigger } from '../lib/gsap'
import { getLenis } from '../lib/lenis'
import {
  resolveStickyHeaderLabel,
  SCENE_IDS,
  type SceneId,
  type StickyHeaderLabel,
} from '../utils/scrollHeader'

export function StickyHeader() {
  const [label, setLabel] = useState<StickyHeaderLabel>('slowframes')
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
    let rafId = 0

    const updateFromScrollPosition = () => {
      const lenis = getLenis()
      const scrollY = lenis ? lenis.scroll : window.scrollY
      const viewportHeight = window.innerHeight

      const photosEl = document.getElementById('photos')
      const photosTop = photosEl
        ? photosEl.getBoundingClientRect().top + window.scrollY
        : null

      const st = ScrollTrigger.getById('scroll-scenes')
      let scenesStart: number | null = st ? st.start : null
      let scenesEnd: number | null = st ? st.end : null

      let stackedSceneTops: { id: SceneId; top: number }[] = []
      if (reducedMotion) {
        const stackedEls = Array.from(
          document.querySelectorAll<HTMLElement>('[data-reduced-scene]'),
        )
        stackedSceneTops = stackedEls
          .map((el) => {
            const id = el.dataset.reducedScene as SceneId | undefined
            if (!id || !SCENE_IDS.includes(id)) return null
            return {
              id,
              top: el.getBoundingClientRect().top + window.scrollY,
            }
          })
          .filter((item): item is { id: SceneId; top: number } => item !== null)
      } else if (scenesStart === null || scenesEnd === null) {
        const scenesEl = document.querySelector<HTMLElement>('[data-testid="scroll-scenes"]')
        if (scenesEl) {
          const top = scenesEl.getBoundingClientRect().top + window.scrollY
          scenesStart = top
          scenesEnd = top + scenesEl.offsetHeight
        }
      }

      const nextLabel = resolveStickyHeaderLabel({
        scrollY,
        viewportHeight,
        scenesStart,
        scenesEnd,
        photosTop,
        reducedMotion,
        stackedSceneTops,
      })

      setLabel((prev) => (prev === nextLabel ? prev : nextLabel))
    }

    const scheduleUpdate = () => {
      if (rafId !== 0) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        updateFromScrollPosition()
      })
    }

    updateFromScrollPosition()
    ScrollTrigger.addEventListener('refresh', scheduleUpdate)
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate)

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ScrollTrigger.removeEventListener('refresh', scheduleUpdate)
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
    }
  }, [reducedMotion])

  const handleScrollTop = useCallback((e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    const lenis = getLenis()
    if (lenis) {
      lenis.scrollTo(0)
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  const isSceneLabel = SCENE_IDS.includes(label as SceneId)

  return (
    <header
      data-testid="sticky-header"
      className="fixed inset-x-0 top-0 z-30 h-12 border-b border-ink/10 bg-base/65 backdrop-blur-md md:h-14"
    >
      <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-8 px-6 md:px-12">
        <a
          href="#"
          onClick={handleScrollTop}
          className="shrink-0 whitespace-nowrap font-display text-sm tracking-tight text-ink transition-colors duration-150 hover:text-accent"
        >
          vix2powered
        </a>

        <span
          data-testid="sticky-header-label"
          aria-live="polite"
          className={`shrink-0 whitespace-nowrap font-display text-sm tracking-tight transition-colors duration-150 ${
            isSceneLabel ? 'text-ink' : 'text-muted'
          }`}
        >
          {label}
        </span>
      </div>
    </header>
  )
}
