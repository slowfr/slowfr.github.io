import { useCallback, useEffect, useState } from 'react'
import { AnonymousInboxPanel } from './components/AnonymousInboxPanel'
import { DotSurfaceHero, type IntroPhase } from './components/DotSurfaceHero'
import { FavoriteSongsShelf } from './components/FavoriteSongsShelf'
import { FooterLinks } from './components/FooterLinks'
import { IntroLoader } from './components/IntroLoader'
import { PixelGallery } from './components/PixelGallery'
import { QuotesView } from './components/QuotesView'
import { ScrollScenes } from './components/ScrollScenes'
import { StickyHeader } from './components/StickyHeader'
import { getLenis } from './lib/lenis'
import {
  resolveAnchorSectionId,
  shouldClearAnchorHashOnLoad,
  type AnchorSectionId,
} from './utils/scrollHeader'
import type { AsciiEyeSplitPayload } from './utils/telemetryField'

export default function App() {
  const [introPhase, setIntroPhase] = useState<IntroPhase>('loading')
  const [eyeSplit, setEyeSplit] = useState<AsciiEyeSplitPayload | null>(null)

  const scrollToAnchorSection = useCallback(
    (sectionId: AnchorSectionId, immediate = false) => {
      if (typeof window === 'undefined') return
      const el = document.getElementById(sectionId)
      if (!el) return

      const targetHash = `#${sectionId}`
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash)
      }

      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const shouldJump = immediate || reduced
      const lenis = getLenis()
      if (lenis) {
        lenis.scrollTo(el, { immediate: shouldJump })
      } else {
        el.scrollIntoView({ behavior: shouldJump ? 'auto' : 'smooth' })
      }
    },
    [],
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
        setIntroPhase('done')
        scrollToAnchorSection(target)
      }
    }
    window.addEventListener('hashchange', syncHashAnchor)
    return () => {
      window.removeEventListener('hashchange', syncHashAnchor)
    }
  }, [scrollToAnchorSection])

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
        <ScrollScenes />
        <FavoriteSongsShelf />
        <PixelGallery />
        <QuotesView />
        <AnonymousInboxPanel />
      </main>
      <FooterLinks />
    </>
  )
}
