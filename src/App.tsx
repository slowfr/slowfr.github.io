import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { DotSurfaceHero, type IntroPhase } from './components/DotSurfaceHero'
import { FooterLinks } from './components/FooterLinks'
import { IntroLoader } from './components/IntroLoader'
import { KineticMarquee } from './components/KineticMarquee'
import { ScrollScenes } from './components/ScrollScenes'
import { StickyHeader } from './components/StickyHeader'
import { ScrollTrigger } from './lib/gsap'
import { getLenis } from './lib/lenis'
import {
  resolveAnchorSectionId,
  shouldClearAnchorHashOnLoad,
  type AnchorSectionId,
} from './utils/scrollHeader'
import type { AsciiEyeSplitPayload } from './utils/telemetryField'

const FavoriteSongsShelf = lazy(() =>
  import('./components/FavoriteSongsShelf').then((m) => ({
    default: m.FavoriteSongsShelf,
  })),
)
const PixelGallery = lazy(() =>
  import('./components/PixelGallery').then((m) => ({
    default: m.PixelGallery,
  })),
)
const QuotesView = lazy(() =>
  import('./components/QuotesView').then((m) => ({
    default: m.QuotesView,
  })),
)
const AnonymousInboxPanel = lazy(() =>
  import('./components/AnonymousInboxPanel').then((m) => ({
    default: m.AnonymousInboxPanel,
  })),
)

const ANCHOR_ORDER: readonly AnchorSectionId[] = ['songs', 'photos', 'quotes', 'notes']

function LazySectionTracker({
  onReady,
  children,
}: {
  onReady: () => void
  children: ReactNode
}) {
  useEffect(() => {
    onReady()
  }, [onReady])
  return <>{children}</>
}

function NearViewportSection({
  id,
  placeholderClassName,
  forceMount,
  onReady,
  children,
}: {
  id: AnchorSectionId
  placeholderClassName: string
  forceMount: boolean
  onReady: () => void
  children: ReactNode
}) {
  const placeholderRef = useRef<HTMLElement>(null)
  const [inRange, setInRange] = useState(
    () => typeof IntersectionObserver === 'undefined',
  )

  const shouldMount = forceMount || inRange

  useEffect(() => {
    if (shouldMount) return
    const target = placeholderRef.current
    if (!target || typeof IntersectionObserver === 'undefined') {
      setInRange(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          observer.disconnect()
          setInRange(true)
        }
      },
      { rootMargin: '1100px 0px', threshold: 0 },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [shouldMount])

  if (!shouldMount) {
    return (
      <section
        id={id}
        ref={placeholderRef}
        className={placeholderClassName}
      />
    )
  }

  return (
    <Suspense
      fallback={<section id={id} className={placeholderClassName} />}
    >
      <LazySectionTracker onReady={onReady}>{children}</LazySectionTracker>
    </Suspense>
  )
}

export default function App() {
  const [introPhase, setIntroPhase] = useState<IntroPhase>('loading')
  const [eyeSplit, setEyeSplit] = useState<AsciiEyeSplitPayload | null>(null)
  const [forcedSections, setForcedSections] = useState<
    Partial<Record<AnchorSectionId, true>>
  >({})
  const refreshRafRef = useRef<number | null>(null)
  const pendingAnchorRef = useRef<{ id: AnchorSectionId; immediate: boolean } | null>(null)
  const pendingAnchorTimerRef = useRef<number | null>(null)

  const clearPendingAnchor = useCallback(() => {
    pendingAnchorRef.current = null
    if (pendingAnchorTimerRef.current !== null) {
      window.clearTimeout(pendingAnchorTimerRef.current)
      pendingAnchorTimerRef.current = null
    }
  }, [])

  const forceMountUpTo = useCallback((sectionId: AnchorSectionId) => {
    const targetIndex = ANCHOR_ORDER.indexOf(sectionId)
    if (targetIndex < 0) return
    setForcedSections((prev) => {
      let changed = false
      const next: Partial<Record<AnchorSectionId, true>> = { ...prev }
      for (let i = 0; i <= targetIndex; i += 1) {
        const key = ANCHOR_ORDER[i]
        if (!next[key]) {
          next[key] = true
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [])

  const performScrollToSection = useCallback(
    (sectionId: AnchorSectionId, immediate: boolean) => {
      const el = document.getElementById(sectionId)
      if (!el) return

      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const shouldJump = immediate || reduced
      const lenis = getLenis()
      if (lenis) {
        lenis.resize()
        lenis.scrollTo(el, { immediate: shouldJump })
      } else {
        el.scrollIntoView({ behavior: shouldJump ? 'auto' : 'smooth' })
      }
    },
    [],
  )

  const scheduleScrollTriggerRefresh = useCallback(() => {
    if (typeof window === 'undefined' || refreshRafRef.current !== null) return
    refreshRafRef.current = window.requestAnimationFrame(() => {
      refreshRafRef.current = null
      ScrollTrigger.refresh()
      const pending = pendingAnchorRef.current
      if (pending) {
        performScrollToSection(pending.id, pending.immediate)
      }
    })
  }, [performScrollToSection])

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.addEventListener('wheel', clearPendingAnchor, { passive: true })
    window.addEventListener('touchstart', clearPendingAnchor, { passive: true })

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (!pendingAnchorRef.current) return
        scheduleScrollTriggerRefresh()
      })
      ro.observe(document.body)
    }

    return () => {
      ro?.disconnect()
      window.removeEventListener('wheel', clearPendingAnchor)
      window.removeEventListener('touchstart', clearPendingAnchor)
      if (refreshRafRef.current !== null) {
        window.cancelAnimationFrame(refreshRafRef.current)
      }
      clearPendingAnchor()
    }
  }, [clearPendingAnchor, scheduleScrollTriggerRefresh])

  const scrollToAnchorSection = useCallback(
    (sectionId: AnchorSectionId, immediate = false) => {
      if (typeof window === 'undefined') return
      forceMountUpTo(sectionId)
      pendingAnchorRef.current = { id: sectionId, immediate }
      if (pendingAnchorTimerRef.current !== null) {
        window.clearTimeout(pendingAnchorTimerRef.current)
      }
      pendingAnchorTimerRef.current = window.setTimeout(clearPendingAnchor, 1400)

      const targetHash = `#${sectionId}`
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash)
      }

      performScrollToSection(sectionId, immediate)
    },
    [clearPendingAnchor, forceMountUpTo, performScrollToSection],
  )

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
    if (shouldClearAnchorHashOnLoad(window.location.hash)) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      )
    }
    window.scrollTo(0, 0)
    getLenis()?.scrollTo(0, { immediate: true })
  }, [])

  useEffect(() => {
    const syncHashAnchor = () => {
      const target = resolveAnchorSectionId(
        window.location.pathname,
        window.location.hash,
      )
      if (target) {
        forceMountUpTo(target)
        setIntroPhase('done')
        scrollToAnchorSection(target)
      }
    }
    window.addEventListener('hashchange', syncHashAnchor)
    return () => {
      window.removeEventListener('hashchange', syncHashAnchor)
    }
  }, [forceMountUpTo, scrollToAnchorSection])

  const handleMorphStart = useCallback(
    (payload: AsciiEyeSplitPayload | null) => {
      setEyeSplit(payload)
      setIntroPhase('morphing')
    },
    [],
  )

  const handleIntroComplete = useCallback(() => {
    setIntroPhase('done')
  }, [])

  return (
    <>
      {introPhase !== 'done' ? (
        <IntroLoader
          onMorphStart={handleMorphStart}
          onComplete={handleIntroComplete}
        />
      ) : null}
      <StickyHeader onNavigateAnchor={scrollToAnchorSection} />
      <main>
        <DotSurfaceHero introPhase={introPhase} eyeSplit={eyeSplit} />
        <KineticMarquee />
        <ScrollScenes />
        <KineticMarquee reverse />
        <NearViewportSection
          id="songs"
          placeholderClassName="min-h-[960px] scroll-mt-14 border-t border-line bg-base py-16 md:py-24"
          forceMount={Boolean(forcedSections.songs)}
          onReady={scheduleScrollTriggerRefresh}
        >
          <FavoriteSongsShelf />
        </NearViewportSection>
        <NearViewportSection
          id="photos"
          placeholderClassName="min-h-[900px] scroll-mt-14 border-t border-line bg-base py-16 md:py-24"
          forceMount={Boolean(forcedSections.photos)}
          onReady={scheduleScrollTriggerRefresh}
        >
          <PixelGallery />
        </NearViewportSection>
        <NearViewportSection
          id="quotes"
          placeholderClassName="min-h-[1450px] scroll-mt-14 border-t border-line bg-base py-16 md:py-24"
          forceMount={Boolean(forcedSections.quotes)}
          onReady={scheduleScrollTriggerRefresh}
        >
          <QuotesView />
        </NearViewportSection>
        <NearViewportSection
          id="notes"
          placeholderClassName="min-h-[640px] scroll-mt-14 border-t border-line bg-base py-16 md:py-24"
          forceMount={Boolean(forcedSections.notes)}
          onReady={scheduleScrollTriggerRefresh}
        >
          <AnonymousInboxPanel />
        </NearViewportSection>
      </main>
      <FooterLinks />
    </>
  )
}
