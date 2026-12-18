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
  ANCHOR_SECTION_IDS,
  computeMagneticOffset,
  resolveStickyHeaderHref,
  resolveStickyHeaderLabel,
  SCENE_HOLD_DURATION,
  SCENE_IDS,
  type AnchorSectionId,
  type SceneId,
  type StickyHeaderLabel,
} from '../utils/scrollHeader'
import { useCursorInteractionsEnabled } from '../utils/useCursorInteractions'

interface MagneticHeaderLinkProps {
  href: string
  onClick: (e: MouseEvent<HTMLAnchorElement>) => void
  reducedMotion: boolean
  cursorEnabled: boolean
  className: string
  children: ReactNode
  testId?: string
  ariaLive?: 'polite' | 'off' | 'assertive'
  ariaLabel?: string
  ariaCurrent?: 'location' | undefined
  tabIndex?: number
}

function MagneticHeaderLink({
  href,
  onClick,
  reducedMotion,
  cursorEnabled,
  className,
  children,
  testId,
  ariaLive,
  ariaLabel,
  ariaCurrent,
  tabIndex,
}: MagneticHeaderLinkProps) {
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const xToRef = useRef<gsap.QuickToFunc | null>(null)
  const yToRef = useRef<gsap.QuickToFunc | null>(null)
  const magneticActive = !reducedMotion && cursorEnabled

  useEffect(() => {
    const link = linkRef.current
    if (!link) return

    if (!magneticActive) {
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
  }, [magneticActive])

  const resetPosition = useCallback(() => {
    const link = linkRef.current
    if (!link || !magneticActive) return
    gsap.to(link, {
      x: 0,
      y: 0,
      duration: 0.45,
      ease: 'elastic.out(1, 0.65)',
      overwrite: 'auto',
    })
  }, [magneticActive])

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLSpanElement>) => {
      if (!magneticActive || e.pointerType === 'touch') return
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
    [magneticActive],
  )

  return (
    <span
      ref={wrapperRef}
      onPointerEnter={magneticActive ? handlePointerMove : undefined}
      onPointerMove={magneticActive ? handlePointerMove : undefined}
      onPointerLeave={magneticActive ? resetPosition : undefined}
      onPointerCancel={magneticActive ? resetPosition : undefined}
      className="relative -mx-1 -my-1.5 inline-flex shrink-0 items-center px-1 py-1.5 sm:-mx-2 sm:px-2"
    >
      <a
        ref={linkRef}
        href={href}
        data-testid={testId}
        aria-live={ariaLive}
        aria-label={ariaLabel}
        aria-current={ariaCurrent}
        tabIndex={tabIndex}
        onClick={onClick}
        className={`inline-block shrink-0 whitespace-nowrap ${
          magneticActive ? 'will-change-transform' : ''
        } ${className}`}
      >
        {children}
      </a>
    </span>
  )
}

export function StickyHeader({
  onNavigateAnchor,
}: {
  onNavigateAnchor?: (sectionId: AnchorSectionId) => void
} = {}) {
  const [label, setLabel] = useState<StickyHeaderLabel>('slowframes')
  const [scrolledPastHero, setScrolledPastHero] = useState<boolean>(false)
  const cursorEnabled = useCursorInteractionsEnabled()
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
    let metricsDirty = true
    let wordmarkBottomDoc: number | null = null
    let songsTop: number | null = null
    let photosTop: number | null = null
    let quotesTop: number | null = null
    let notesTop: number | null = null
    let scenesStart: number | null = null
    let scenesEnd: number | null = null
    let stackedSceneTops: { id: SceneId; top: number }[] = []

    const readSectionTop = (id: string): number | null => {
      const el = document.getElementById(id)
      return el ? el.getBoundingClientRect().top + window.scrollY : null
    }

    const measureMetrics = () => {
      metricsDirty = false
      const scrollY = window.scrollY
      const wordmarkEl = document.querySelector<HTMLElement>('[data-hero-wordmark]')
      wordmarkBottomDoc = wordmarkEl
        ? wordmarkEl.getBoundingClientRect().bottom + scrollY
        : null
      songsTop = readSectionTop('songs')
      photosTop = readSectionTop('photos')
      quotesTop = readSectionTop('quotes')
      notesTop = readSectionTop('notes')

      const st = ScrollTrigger.getById('scroll-scenes')
      scenesStart = st ? st.start : null
      scenesEnd = st ? st.end : null

      stackedSceneTops = []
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
              top: el.getBoundingClientRect().top + scrollY,
            }
          })
          .filter((item): item is { id: SceneId; top: number } => item !== null)
      } else if (scenesStart === null || scenesEnd === null) {
        const scenesEl = document.querySelector<HTMLElement>('[data-testid="scroll-scenes"]')
        if (scenesEl) {
          const top = scenesEl.getBoundingClientRect().top + scrollY
          scenesStart = top
          scenesEnd = top + scenesEl.offsetHeight
        }
      }
    }

    const updateFromScrollPosition = () => {
      if (metricsDirty) {
        measureMetrics()
      }
      const lenis = getLenis()
      const scrollY = lenis ? lenis.scroll : window.scrollY
      const viewportHeight = window.innerHeight

      const pastHeroWordmark =
        wordmarkBottomDoc !== null
          ? wordmarkBottomDoc - scrollY < 64
          : scrollY > 220
      setScrolledPastHero((prev) =>
        prev === pastHeroWordmark ? prev : pastHeroWordmark,
      )

      const nextLabel = resolveStickyHeaderLabel({
        scrollY,
        viewportHeight,
        scenesStart,
        scenesEnd,
        songsTop,
        photosTop,
        quotesTop,
        notesTop,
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

    const invalidateAndSchedule = () => {
      metricsDirty = true
      scheduleUpdate()
    }

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(invalidateAndSchedule)
        : null
    ro?.observe(document.body)

    updateFromScrollPosition()
    ScrollTrigger.addEventListener('refresh', invalidateAndSchedule)
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', invalidateAndSchedule)

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      ro?.disconnect()
      ScrollTrigger.removeEventListener('refresh', invalidateAndSchedule)
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', invalidateAndSchedule)
    }
  }, [reducedMotion])

  const scrollToPosition = useCallback(
    (target: number | HTMLElement) => {
      const lenis = getLenis()
      if (lenis) {
        lenis.scrollTo(target, { immediate: reducedMotion })
        return
      }
      if (typeof target === 'number') {
        window.scrollTo({
          top: target,
          behavior: reducedMotion ? 'auto' : 'smooth',
        })
      } else {
        target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
      }
    },
    [reducedMotion],
  )

  const handleScrollTop = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault()
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname)
      }
      scrollToPosition(0)
    },
    [scrollToPosition],
  )

  const handleAnchorClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>, sectionId: AnchorSectionId) => {
      e.preventDefault()
      if (onNavigateAnchor) {
        onNavigateAnchor(sectionId)
        return
      }
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `#${sectionId}`)
      }
      const el = document.getElementById(sectionId)
      if (el) {
        scrollToPosition(el)
      }
    },
    [onNavigateAnchor, scrollToPosition],
  )

  const handleLabelClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault()
      if (label === 'slowframes') {
        scrollToPosition(0)
        return
      }
      if (
        label === 'songs' ||
        label === 'photos' ||
        label === 'quotes' ||
        label === 'notes'
      ) {
        handleAnchorClick(e, label)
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
    [handleAnchorClick, label, scrollToPosition],
  )

  const isSceneLabel = SCENE_IDS.includes(label as SceneId)
  const labelHref = resolveStickyHeaderHref(label)

  return (
    <header
      data-testid="sticky-header"
      data-cursor-enabled={cursorEnabled ? 'true' : 'false'}
      className={`fixed inset-x-0 top-0 z-30 h-12 transition-colors duration-200 md:h-14 ${
        scrolledPastHero
          ? 'border-b border-ink/10 bg-base/95'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-2 px-3.5 sm:gap-4 sm:px-5 md:px-12">
        <div
          aria-hidden={!scrolledPastHero}
          className={`transition-opacity duration-200 ${
            scrolledPastHero
              ? 'opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
        >
          <MagneticHeaderLink
            href="#"
            onClick={handleScrollTop}
            reducedMotion={reducedMotion}
            cursorEnabled={cursorEnabled}
            tabIndex={scrolledPastHero ? 0 : -1}
            ariaLabel="Back to top"
            className="font-display text-[11px] tracking-[0.015em] text-ink transition-colors duration-150 hover:text-accent sm:text-sm"
          >
            vix2powered
          </MagneticHeaderLink>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-5">
          <nav
            aria-label="Section navigation"
            className="flex items-center gap-2.5 sm:gap-5"
          >
            {ANCHOR_SECTION_IDS.map((sectionId) => {
              const isCurrent = label === sectionId
              return (
                <MagneticHeaderLink
                  key={sectionId}
                  href={`#${sectionId}`}
                  onClick={(e) => handleAnchorClick(e, sectionId)}
                  reducedMotion={reducedMotion}
                  cursorEnabled={cursorEnabled}
                  testId={`sticky-header-${sectionId}`}
                  ariaCurrent={isCurrent ? 'location' : undefined}
                  ariaLabel={`Jump to ${sectionId} section`}
                  className={`border-b py-1 font-display text-[11px] tracking-[0.015em] transition-colors duration-150 sm:text-sm ${
                    isCurrent
                      ? 'border-accent text-ink'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {sectionId}
                </MagneticHeaderLink>
              )
            })}
          </nav>

          {!ANCHOR_SECTION_IDS.includes(label as AnchorSectionId) && (
            <span className="hidden items-center gap-5 md:inline-flex">
              <span aria-hidden="true" className="h-3 w-px bg-ink/15" />

              <MagneticHeaderLink
                href={labelHref}
                onClick={handleLabelClick}
                reducedMotion={reducedMotion}
                cursorEnabled={cursorEnabled}
                testId="sticky-header-label"
                ariaLive="polite"
                ariaLabel={`Current section: ${label}`}
                className={`font-display text-sm tracking-[0.015em] transition-colors duration-150 ${
                  isSceneLabel ? 'text-accent hover:text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {label}
              </MagneticHeaderLink>
            </span>
          )}
        </div>
      </div>
    </header>
  )
}
