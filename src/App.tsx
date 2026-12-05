import { DotSurfaceHero } from './components/DotSurfaceHero'
import { FooterLinks } from './components/FooterLinks'
import { PixelGallery } from './components/PixelGallery'
import { ScrollScenes } from './components/ScrollScenes'
import { StickyHeader } from './components/StickyHeader'

export default function App() {
  return (
    <>
      <StickyHeader />
      <main>
        <DotSurfaceHero />
        <ScrollScenes />
        <PixelGallery />
      </main>
      <FooterLinks />
    </>
  )
}



