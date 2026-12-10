import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { gsap, ScrollTrigger } from '../lib/gsap'
import { getLenis } from '../lib/lenis'
import {
  computeMagneticOffset,
  resolveStickyHeaderHref,
  resolveStickyHeaderLabel,
  SCENE_HOLD_DURATION,
  SCENE_IDS,
  type SceneId,
  type StickyHeaderLabel,
} from '../utils/scrollHeader'

interface MagneticHeaderLinkProps {
  href: string
  onClick: (e: MouseEvent<HTMLAnchorElement>) => void
  reducedMotion: boolean
  className: string
  children: ReactNode
  testId?: string
  ariaLive?: 'polite' | 'off' | 'assertive'
  ariaLabel?: string
}

function MagneticHeaderLink({
  href,
  onClick,
  reducedMotion,
  className,
  children,
  testId,
  ariaLive,
  ariaLabel,
}: MagneticHeaderLinkProps) {
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const xToRef = useRef<gsap.QuickToFunc | null>(null)
  const yToRef = useRef<gsap.QuickToFunc | null>(null)

  useEffect(() => {
    const link = linkRef.current
    if (!link) return

    if (reducedMotion) {
      xToRef.current = null
      yToRef.current = null
      gsap.set(link, { clearProps: 'x,y' })
      return
    }

    xToRef.current = gsap.quickTo(link, 'x', {
      duration: 0.28,
      ease: 'power3.out',
    })
    yToRef.current = gsap.quickTo(link, 'y', {
      duration: 0.28,
      ease: 'power3.out',
    })

    return () => {
      xToRef.current = null
      yToRef.current = null
      gsap.killTweensOf(link)
      gsap.set(link, { clearProps: 'x,y' })
    }
  }, [reducedMotion])

  const resetPosition = useCallback(() => {
    const link = linkRef.current
    if (!link || reducedMotion) return
    gsap.to(link, {
      x: 0,
      y: 0,
      duration: 0.45,
      ease: 'elastic.out(1, 0.65)',
      overwrite: 'auto',
    })
  }, [reducedMotion])

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLSpanElement>) => {
      if (reducedMotion || e.pointerType === 'touch') return
      const wrapper = wrapperRef.current
      if (!wrapper) return
      const { x, y } = computeMagneticOffset(
        e.clientX,
        e.clientY,
        wrapper.getBoundingClientRect(),
      )
      xToRef.current?.(x)
      yToRef.current?.(y)
    },
    [reducedMotion],
  )

  return (
    <span
      ref={wrapperRef}
      onPointerEnter={handlePointerMove}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPosition}
      onPointerCancel={resetPosition}
      className="relative -mx-2 -my-1.5 inline-flex shrink-0 items-center px-2 py-1.5"
    >
      <a
        ref={linkRef}
        href={href}
        data-testid={testId}
        aria-live={ariaLive}
        aria-label={ariaLabel}
        onClick={onClick}
        className={`inline-block shrink-0 whitespace-nowrap will-change-transform ${className}`}
      >
        {children}
      </a>
    </span>
  )
}

export function StickyHeader() {
  const [label, setLabel] = useState<StickyHeaderLabel>('slowframes')
  const [scrolledPastHero, setScrolledPastHero] = useState<boolean>(false)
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

      const wordmarkEl = document.querySelector<HTMLElement>('[data-hero-wordmark]')
      const pastHeroWordmark = wordmarkEl
        ? wordmarkEl.getBoundingClientRect().bottom < 64
        : scrollY > 220
      setScrolledPastHero((prev) =>
        prev === pastHeroWordmark ? prev : pastHeroWordmark,
      )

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

  const scrollToPosition = useCallback((target: number | HTMLElement) => {
    const lenis = getLenis()
    if (lenis) {
      lenis.scrollTo(target)
      return
    }
    if (typeof target === 'number') {
      window.scrollTo({ top: target, behavior: 'smooth' })
    } else {
      target.scrollIntoView({ behavior: 'smooth' })
    }
  }, [])

  const handleScrollTop = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault()
      scrollToPosition(0)
    },
    [scrollToPosition],
  )

  const handleLabelClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault()
      if (label === 'slowframes') {
        scrollToPosition(0)
        return
      }
      if (label === 'photos') {
        const photosEl = document.getElementById('photos')
        if (photosEl) scrollToPosition(photosEl)
        return
      }

      const st = ScrollTrigger.getById('scroll-scenes')
      const sceneIndex = SCENE_IDS.indexOf(label as SceneId)
      if (st && sceneIndex >= 0) {
        const total = SCENE_IDS.length - 1 + SCENE_HOLD_DURATION
        const targetY = Math.round(st.start + (st.end - st.start) * (sceneIndex / total))
        scrollToPosition(targetY)
        return
      }

      const scenesEl =
        document.querySelector<HTMLElement>(`[data-reduced-scene="${label}"]`) ??
        document.querySelector<HTMLElement>('[data-testid="scroll-scenes"]')
      if (scenesEl) {
        scrollToPosition(scenesEl)
      }
    },
    [label, scrollToPosition],
  )

  const isSceneLabel = SCENE_IDS.includes(label as SceneId)
  const labelHref = resolveStickyHeaderHref(label)

  return (
    <header
      data-testid="sticky-header"
      className={`fixed inset-x-0 top-0 z-30 h-12 transition-colors duration-200 md:h-14 ${
        scrolledPastHero
          ? 'border-b border-ink/10 bg-base/80 backdrop-blur-md'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-8 px-6 md:px-12">
        <div
          aria-hidden={!scrolledPastHero}
          className={`transition-opacity duration-200 ${
            scrolledPastHero ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <MagneticHeaderLink
            href="#"
            onClick={handleScrollTop}
            reducedMotion={reducedMotion}
            ariaLabel="Back to top"
            className="font-display text-sm tracking-tight text-ink transition-colors duration-150 hover:text-accent"
          >
            vix2powered
          </MagneticHeaderLink>
        </div>

        <MagneticHeaderLink
          href={labelHref}
          onClick={handleLabelClick}
          reducedMotion={reducedMotion}
          testId="sticky-header-label"
          ariaLive="polite"
          ariaLabel={`Current section: ${label}`}
          className={`font-display text-sm tracking-tight transition-colors duration-150 ${
            isSceneLabel ? 'text-ink hover:text-accent' : 'text-muted hover:text-ink'
          }`}
        >
          {label}
        </MagneticHeaderLink>
      </div>
    </header>
  )
}
