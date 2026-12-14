import { useEffect, type ReactNode } from 'react'
import Lenis from 'lenis'
import { gsap, ScrollTrigger } from '../lib/gsap'
import { clearActiveLenis, setActiveLenis } from '../lib/lenis'

interface SmoothScrollProviderProps {
  children: ReactNode
}

export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
    window.scrollTo(0, 0)

    const lenis = new Lenis({
      anchors: true,
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1,
      wheelMultiplier: 1,
      autoResize: true,
    })
    lenis.scrollTo(0, { immediate: true })
    setActiveLenis(lenis)

    const onScroll = () => ScrollTrigger.update()
    lenis.on('scroll', onScroll)

    let orientTimerId = 0
    const onOrientationChange = () => {
      if (orientTimerId !== 0) window.clearTimeout(orientTimerId)
      orientTimerId = window.setTimeout(() => {
        orientTimerId = 0
        lenis.resize()
        ScrollTrigger.refresh()
      }, 140)
    }
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })

    const tick = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    return () => {
      if (orientTimerId !== 0) window.clearTimeout(orientTimerId)
      window.removeEventListener('orientationchange', onOrientationChange)
      gsap.ticker.remove(tick)
      lenis.off('scroll', onScroll)
      lenis.destroy()
      clearActiveLenis(lenis)
    }
  }, [])

  return <>{children}</>
}
