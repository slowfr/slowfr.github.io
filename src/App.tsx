import { useCallback, useState } from 'react'
import { DotSurfaceHero, type IntroPhase } from './components/DotSurfaceHero'
import { FooterLinks } from './components/FooterLinks'
import { IntroLoader } from './components/IntroLoader'
import { PixelGallery } from './components/PixelGallery'
import { ScrollScenes } from './components/ScrollScenes'
import { StickyHeader } from './components/StickyHeader'

export default function App() {
  const [introPhase, setIntroPhase] = useState<IntroPhase>('loading')

  const handleMorphStart = useCallback(() => {
    setIntroPhase('morphing')
  }, [])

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
      <StickyHeader />
      <main>
        <DotSurfaceHero introPhase={introPhase} />
        <ScrollScenes />
        <PixelGallery />
      </main>
      <FooterLinks />
    </>
  )
}
