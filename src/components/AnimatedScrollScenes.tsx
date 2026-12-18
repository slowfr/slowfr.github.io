import { useGSAP } from '@gsap/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { gsap, ScrollTrigger } from '../lib/gsap'
import { getLenis } from '../lib/lenis'
import {
  computeVelocityScaleX,
  computeVelocitySkewDeg,
  MASKED_CHAR_TRAVEL,
  MOTION_EASE,
  SCENE_VELOCITY_CONFIG,
  splitChars,
  type SplitHelperResult,
  useScrollVelocityRef,
} from '../lib/motion'
import {
  computeMagneticSceneSnapTarget,
  computeTouchDirectionalSceneSnapTarget,
} from '../utils/canvasMath'
import {
  computeScenePinDistance,
  detectTouchOrCoarseDevice,
  resolveSceneScrollContainerHeight,
  SCENE_HOLD_DURATION,
} from '../utils/scrollHeader'
import { GamingScene } from './scenes/GamingScene'
import { MusicScene } from './scenes/MusicScene'
import { PhotographyScene } from './scenes/PhotographyScene'
import { SceneFieldBackdrop } from './scenes/SceneFieldBackdrop'
import { SCENES, type SceneSpec } from './scenes/shared'
import { TechScene } from './scenes/TechScene'

ScrollTrigger.config({ ignoreMobileResize: true })

function SceneBody({
  scene,
  active,
  reducedMotion,
  cursorEnabled,
}: {
  scene: SceneSpec
  active: boolean
  reducedMotion: boolean
  cursorEnabled: boolean
}) {
  if (scene.id === 'tech') {
    return (
      <TechScene
        scene={scene}
        active={active}
        reducedMotion={reducedMotion}
        cursorEnabled={cursorEnabled}
      />
    )
  }
  if (scene.id === 'gaming') {
    return (
      <GamingScene
        scene={scene}
        active={active}
        reducedMotion={reducedMotion}
        cursorEnabled={cursorEnabled}
      />
    )
  }
  if (scene.id === 'music') {
    return (
      <MusicScene
        scene={scene}
        active={active}
        reducedMotion={reducedMotion}
        cursorEnabled={cursorEnabled}
      />
    )
  }
  return (
    <PhotographyScene
      scene={scene}
      active={active}
      reducedMotion={reducedMotion}
      cursorEnabled={cursorEnabled}
    />
  )
}

export function AnimatedScrollScenes({ cursorEnabled }: { cursorEnabled: boolean }) {
  const reducedMotion = false
  const sectionRef = useRef<HTMLElement>(null)
  const sceneRefs = useRef<(HTMLDivElement | null)[]>([])
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null)
  const targetProgressRef = useRef(0)
  const isMagneticSnappingRef = useRef(false)
  const isTouchingRef = useRef(false)
  const gestureStartScrollYRef = useRef(0)
  const lastInputTypeRef = useRef<'touch' | 'wheel'>(
    detectTouchOrCoarseDevice() ? 'touch' : 'wheel',
  )
  const scheduleMagneticCheckRef = useRef<(() => void) | null>(null)
  const velocityRef = useScrollVelocityRef()
  const [activeIndex, setActiveIndex] = useState(0)
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() =>
    detectTouchOrCoarseDevice(),
  )

  // Re-measure after layout settles: fonts ready, window load, and content above #scenes resize
  useEffect(() => {
    let rafId = 0
    const debouncedRefresh = () => {
      if (rafId !== 0) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        const st = scrollTriggerRef.current
        if (st && st.isActive) {
          // Defer refresh while actively scrolling inside pinned range
          return
        }
        ScrollTrigger.refresh()
        if (st) {
          st.animation?.progress(st.progress)
        }
      })
    }

    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(debouncedRefresh)
    }
    window.addEventListener('load', debouncedRefresh, { passive: true })

    const aboveScenesEl = document.querySelector<HTMLElement>('main > *:first-child')
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && aboveScenesEl) {
      let lastHeight = aboveScenesEl.clientHeight
      ro = new ResizeObserver(() => {
        const h = aboveScenesEl.clientHeight
        if (Math.abs(h - lastHeight) >= 8) {
          lastHeight = h
          debouncedRefresh()
        }
      })
      ro.observe(aboveScenesEl)
    }

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      window.removeEventListener('load', debouncedRefresh)
      ro?.disconnect()
    }
  }, [])

  useEffect(() => {
    const coarseMql = window.matchMedia('(pointer: coarse)')
    let orientTimerId = 0
    let resizeTimerId = 0

    const syncInputCapabilities = () => {
      const nextTouch = detectTouchOrCoarseDevice()
      setIsTouchDevice((prev) => {
        if (prev !== nextTouch) {
          lastInputTypeRef.current = nextTouch ? 'touch' : 'wheel'
        }
        return nextTouch
      })
    }

    const onResize = () => {
      syncInputCapabilities()
      if (resizeTimerId !== 0) window.clearTimeout(resizeTimerId)
      resizeTimerId = window.setTimeout(() => {
        resizeTimerId = 0
        ScrollTrigger.refresh()
      }, 150)
    }

    const onOrientationChange = () => {
      syncInputCapabilities()
      if (orientTimerId !== 0) window.clearTimeout(orientTimerId)
      orientTimerId = window.setTimeout(() => {
        orientTimerId = 0
        ScrollTrigger.refresh()
      }, 150)
    }

    syncInputCapabilities()
    coarseMql.addEventListener('change', syncInputCapabilities)
    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('orientationchange', onOrientationChange, { passive: true })

    return () => {
      if (orientTimerId !== 0) window.clearTimeout(orientTimerId)
      if (resizeTimerId !== 0) window.clearTimeout(resizeTimerId)
      coarseMql.removeEventListener('change', syncInputCapabilities)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onOrientationChange)
    }
  }, [])

  const scrollToScene = useCallback((index: number) => {
    const st = scrollTriggerRef.current
    if (!st) return
    const slices = SCENES.length - 1
    const total = slices + SCENE_HOLD_DURATION
    const clampedIndex = Math.max(0, Math.min(slices, index))
    const targetY = Math.round(st.start + (st.end - st.start) * (clampedIndex / total))

    const lenis = getLenis()
    isMagneticSnappingRef.current = true
    gestureStartScrollYRef.current = targetY
    if (lenis) {
      lenis.scrollTo(targetY, {
        duration: 0.5,
        easing: (t) => 1 - Math.pow(1 - t, 3),
        onComplete: () => {
          isMagneticSnappingRef.current = false
          gestureStartScrollYRef.current = targetY
        },
      })
    } else {
      window.scrollTo({ top: targetY, behavior: 'smooth' })
      window.setTimeout(() => {
        isMagneticSnappingRef.current = false
        gestureStartScrollYRef.current = targetY
      }, 450)
    }
  }, [])

  useGSAP(
    () => {
      const section = sectionRef.current
      if (!section || reducedMotion) return

      const sceneEls = sceneRefs.current.filter(
        (el): el is HTMLDivElement => el !== null,
      )
      if (sceneEls.length !== SCENES.length) return

      const splitResults: SplitHelperResult[] = []

      const backLayers = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-layer="back"]'),
      )
      const midLayers = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-layer="mid"]'),
      )
      const frontLayers = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-layer="front"]'),
      )
      const giants = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-giant]'),
      )
      const indexEls = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-index]'),
      )
      const headings = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-heading]'),
      )
      const copies = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-copy]'),
      )
      const hints = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-hint]'),
      )
      const surfaces = sceneEls.map((el) =>
        el.querySelector<HTMLElement>('[data-scene-surface]'),
      )

      const giantCharGroups = giants.map((el) => {
        if (!el) return []
        const res = splitChars(el, { mask: 'chars', aria: 'hidden' })
        splitResults.push(res)
        return res.chars
      })

      const headingCharGroups = headings.map((el) => {
        if (!el) return []
        const res = splitChars(el, { mask: 'chars', aria: 'auto' })
        splitResults.push(res)
        return res.chars
      })

      const slices = SCENES.length - 1
      const hold = SCENE_HOLD_DURATION
      const total = slices + hold

      gsap.set(sceneEls, { autoAlpha: 0, y: 0 })
      gsap.set(sceneEls[0], { autoAlpha: 1, y: 0 })
      gsap.set(
        [...backLayers, ...midLayers, ...frontLayers, ...indexEls, ...headings, ...copies, ...hints, ...surfaces].filter(
          Boolean,
        ),
        { y: 0, opacity: 1 },
      )

      for (let idx = 1; idx < SCENES.length; idx += 1) {
        if (giantCharGroups[idx]?.length) {
          gsap.set(giantCharGroups[idx], {
            yPercent: MASKED_CHAR_TRAVEL.sceneGiantEnterYPercent,
            rotation: 3,
            skewX: 5,
            opacity: 0,
          })
        }
        if (headingCharGroups[idx]?.length) {
          gsap.set(headingCharGroups[idx], {
            yPercent: MASKED_CHAR_TRAVEL.sceneHeadingEnterYPercent,
            rotation: 3,
            opacity: 0,
          })
        }
      }

      const getStableViewportHeight = () =>
        resolveSceneScrollContainerHeight(section.clientHeight, window.innerHeight)

      const tl = gsap.timeline({
        defaults: { ease: 'none', duration: 1 },
        scrollTrigger: {
          id: 'scroll-scenes',
          trigger: section,
          start: 'top top',
          end: () =>
            `+=${computeScenePinDistance(
              SCENES.length,
              getStableViewportHeight(),
              isTouchDevice,
            )}`,
          pin: true,
          scrub: SCENE_VELOCITY_CONFIG.scrub,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            targetProgressRef.current = self.progress
            const next = Math.min(slices, Math.floor(self.progress * total + 0.42))
            setActiveIndex((prev) => (prev === next ? prev : next))

            // Safety net: if no scene wrapper has visibility visible and opacity > 0.05, force active scene autoAlpha 1
            let anyVisible = false
            for (const el of sceneEls) {
              if (el && Number(getComputedStyle(el).opacity) > 0.05 && getComputedStyle(el).visibility !== 'hidden') {
                anyVisible = true
                break
              }
            }
            if (!anyVisible) {
              gsap.set(sceneEls, { autoAlpha: 0 })
              gsap.set(sceneEls[next], { autoAlpha: 1 })
            }

            scheduleMagneticCheckRef.current?.()
          },
        },
      })

      scrollTriggerRef.current = tl.scrollTrigger ?? null

      for (let i = 0; i < slices; i += 1) {
        const outBack = backLayers[i]
        const outMid = midLayers[i]
        const outFront = frontLayers[i]
        const outGiantChars = giantCharGroups[i] ?? []
        const outHeadingChars = headingCharGroups[i] ?? []
        const outIdx = indexEls[i]
        const outCopy = copies[i]
        const outHint = hints[i]
        const outSurface = surfaces[i]

        const inBack = backLayers[i + 1]
        const inMid = midLayers[i + 1]
        const inFront = frontLayers[i + 1]
        const inGiantChars = giantCharGroups[i + 1] ?? []
        const inHeadingChars = headingCharGroups[i + 1] ?? []
        const inIdx = indexEls[i + 1]
        const inCopy = copies[i + 1]
        const inHint = hints[i + 1]
        const inSurface = surfaces[i + 1]

        if (outBack) tl.to(outBack, { y: -22, duration: 0.52 }, i)
        if (outMid) tl.to(outMid, { y: -36, duration: 0.52 }, i)
        if (outFront) tl.to(outFront, { y: -50, duration: 0.52 }, i)

        if (outGiantChars.length) {
          tl.to(
            outGiantChars,
            {
              yPercent: MASKED_CHAR_TRAVEL.sceneGiantExitYPercent,
              rotation: -4,
              skewX: -6,
              opacity: 0,
              stagger: { each: SCENE_VELOCITY_CONFIG.outGiantCharStagger, from: 'start' },
              duration: 0.34,
              ease: MOTION_EASE.in,
            },
            i + 0.04,
          )
        }
        if (outHeadingChars.length) {
          tl.to(
            outHeadingChars,
            {
              yPercent: MASKED_CHAR_TRAVEL.sceneHeadingExitYPercent,
              rotation: -3,
              opacity: 0,
              stagger: { each: SCENE_VELOCITY_CONFIG.outHeadingCharStagger, from: 'start' },
              duration: 0.32,
              ease: MOTION_EASE.in,
            },
            i + 0.08,
          )
        }
        if (outIdx) {
          tl.to(outIdx, { y: -26, opacity: 0, duration: 0.24, ease: MOTION_EASE.in }, i + 0.06)
        }
        if (outCopy) {
          tl.to(outCopy, { y: -28, opacity: 0, duration: 0.28, ease: MOTION_EASE.in }, i + 0.14)
        }
        if (outHint) {
          tl.to(outHint, { y: -20, opacity: 0, duration: 0.26, ease: MOTION_EASE.in }, i + 0.18)
        }
        if (outSurface) {
          tl.to(outSurface, { y: -18, opacity: 0.15, duration: 0.32, ease: MOTION_EASE.in }, i + 0.16)
        }

        // Remove dip between scenes: overlap outgoing fade-out and incoming fade-in
        tl.to(
          sceneEls[i],
          { autoAlpha: 0, duration: 0.35, ease: MOTION_EASE.in },
          i + 0.22,
        ).fromTo(
          sceneEls[i + 1],
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.35, ease: MOTION_EASE.out },
          i + 0.25,
        )

        if (inBack) {
          tl.fromTo(inBack, { y: 24 }, { y: 0, duration: 0.5, ease: MOTION_EASE.out }, i + 0.25)
        }
        if (inMid) {
          tl.fromTo(inMid, { y: 40 }, { y: 0, duration: 0.48, ease: MOTION_EASE.out }, i + 0.25)
        }
        if (inFront) {
          tl.fromTo(inFront, { y: 56 }, { y: 0, duration: 0.46, ease: MOTION_EASE.out }, i + 0.25)
        }

        if (inGiantChars.length) {
          tl.fromTo(
            inGiantChars,
            {
              yPercent: MASKED_CHAR_TRAVEL.sceneGiantEnterYPercent,
              rotation: 3,
              skewX: 5,
              opacity: 0,
            },
            {
              yPercent: 0,
              rotation: 0,
              skewX: 0,
              opacity: 1,
              stagger: { each: SCENE_VELOCITY_CONFIG.inGiantCharStagger, from: 'start' },
              duration: 0.42,
              ease: MOTION_EASE.overshoot,
            },
            i + 0.25,
          )
        }
        if (inIdx) {
          tl.fromTo(
            inIdx,
            { y: 28, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.34, ease: MOTION_EASE.out },
            i + 0.25,
          )
        }
        if (inHeadingChars.length) {
          tl.fromTo(
            inHeadingChars,
            { yPercent: MASKED_CHAR_TRAVEL.sceneHeadingEnterYPercent, rotation: 3, opacity: 0 },
            {
              yPercent: 0,
              rotation: 0,
              opacity: 1,
              stagger: { each: SCENE_VELOCITY_CONFIG.inHeadingCharStagger, from: 'start' },
              duration: 0.44,
              ease: MOTION_EASE.overshoot,
            },
            i + 0.25,
          )
        }
        if (inCopy) {
          tl.fromTo(
            inCopy,
            { y: 34, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.38, ease: MOTION_EASE.out },
            i + 0.25,
          )
        }
        if (inSurface) {
          tl.fromTo(
            inSurface,
            { y: 26, opacity: 0.15 },
            { y: 0, opacity: 1, duration: 0.4, ease: MOTION_EASE.out },
            i + 0.25,
          )
        }
        if (inHint) {
          tl.fromTo(
            inHint,
            { y: 22, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.34, ease: MOTION_EASE.out },
            i + 0.25,
          )
        }
      }

      tl.to({}, { duration: hold }, slices)

      if (tl.scrollTrigger) {
        const st = tl.scrollTrigger
        st.refresh()
        tl.progress(st.progress)
      }

      let snapTimerId = 0
      let fallbackTween: gsap.core.Tween | null = null

      const clearSnapTimer = () => {
        if (snapTimerId !== 0) {
          window.clearTimeout(snapTimerId)
          snapTimerId = 0
        }
      }

      const cancelActiveSnap = () => {
        clearSnapTimer()
        if (fallbackTween) {
          fallbackTween.kill()
          fallbackTween = null
        }
        isMagneticSnappingRef.current = false
      }

      const runMagneticCheck = () => {
        const st = tl.scrollTrigger
        if (!st || isMagneticSnappingRef.current || isTouchingRef.current) return

        const lenis = getLenis()
        if (lenis && Math.abs(lenis.velocity) > 0.35) {
          snapTimerId = window.setTimeout(runMagneticCheck, 90)
          return
        }

        const currentY = lenis ? lenis.scroll : window.scrollY
        const stableVh = getStableViewportHeight()
        const useTouchDirectional =
          isTouchDevice && lastInputTypeRef.current === 'touch'

        const targetY = useTouchDirectional
          ? computeTouchDirectionalSceneSnapTarget({
              scrollY: currentY,
              gestureStartScrollY: gestureStartScrollYRef.current,
              start: st.start,
              end: st.end,
              viewportHeight: stableVh,
              sceneCount: SCENES.length,
              holdDuration: hold,
            })
          : computeMagneticSceneSnapTarget({
              scrollY: currentY,
              start: st.start,
              end: st.end,
              viewportHeight: stableVh,
              sceneCount: SCENES.length,
              holdDuration: hold,
            })

        if (targetY === null) {
          gestureStartScrollYRef.current = currentY
          return
        }

        isMagneticSnappingRef.current = true
        const snapDuration = useTouchDirectional ? 0.38 : 0.42
        if (lenis) {
          lenis.scrollTo(targetY, {
            duration: snapDuration,
            easing: (t) => 1 - Math.pow(1 - t, 3),
            lock: false,
            onComplete: () => {
              isMagneticSnappingRef.current = false
              gestureStartScrollYRef.current = targetY
            },
          })
        } else {
          const proxy = { y: window.scrollY }
          fallbackTween = gsap.to(proxy, {
            y: targetY,
            duration: snapDuration,
            ease: 'power3.out',
            onUpdate: () => {
              window.scrollTo(0, proxy.y)
            },
            onComplete: () => {
              isMagneticSnappingRef.current = false
              gestureStartScrollYRef.current = targetY
              fallbackTween = null
            },
          })
        }
      }

      const scheduleMagneticCheck = () => {
        if (isMagneticSnappingRef.current || isTouchingRef.current) return
        clearSnapTimer()
        const delayMs =
          isTouchDevice && lastInputTypeRef.current === 'touch' ? 115 : 155
        snapTimerId = window.setTimeout(runMagneticCheck, delayMs)
      }
      scheduleMagneticCheckRef.current = scheduleMagneticCheck

      const onWheelStart = () => {
        lastInputTypeRef.current = 'wheel'
        cancelActiveSnap()
      }

      const onTouchStart = () => {
        lastInputTypeRef.current = 'touch'
        isTouchingRef.current = true
        cancelActiveSnap()
        const lenis = getLenis()
        gestureStartScrollYRef.current = lenis ? lenis.scroll : window.scrollY
      }

      const onTouchEnd = () => {
        isTouchingRef.current = false
        scheduleMagneticCheck()
      }

      window.addEventListener('scroll', scheduleMagneticCheck, { passive: true })
      window.addEventListener('wheel', onWheelStart, { passive: true })
      window.addEventListener('touchstart', onTouchStart, { passive: true })
      window.addEventListener('touchend', onTouchEnd, { passive: true })
      window.addEventListener('touchcancel', onTouchEnd, { passive: true })

      return () => {
        clearSnapTimer()
        fallbackTween?.kill()
        scheduleMagneticCheckRef.current = null
        isTouchingRef.current = false
        window.removeEventListener('scroll', scheduleMagneticCheck)
        window.removeEventListener('wheel', onWheelStart)
        window.removeEventListener('touchstart', onTouchStart)
        window.removeEventListener('touchend', onTouchEnd)
        window.removeEventListener('touchcancel', onTouchEnd)
        scrollTriggerRef.current = null
        isMagneticSnappingRef.current = false
        tl.scrollTrigger?.kill()
        tl.kill()
        for (const res of splitResults) {
          res.revert()
        }
        gsap.set(
          [...backLayers, ...midLayers, ...frontLayers, ...indexEls, ...headings, ...copies, ...hints, ...surfaces].filter(
            Boolean,
          ),
          { clearProps: 'y,opacity' },
        )
      }
    },
    { scope: sectionRef, dependencies: [reducedMotion, isTouchDevice] },
  )

  useEffect(() => {
    const section = sectionRef.current
    if (!section || reducedMotion) return

    const giantWrappers = Array.from(
      section.querySelectorAll<HTMLElement>('[data-scene-giant-velocity]'),
    )
    const headingWrappers = Array.from(
      section.querySelectorAll<HTMLElement>('[data-scene-heading-velocity]'),
    )
    if (!giantWrappers.length && !headingWrappers.length) return

    let inView = false
    let rafId = 0

    const resetWrappers = () => {
      for (const el of giantWrappers) {
        if (el.style.transform) el.style.transform = ''
      }
      for (const el of headingWrappers) {
        if (el.style.transform) el.style.transform = ''
      }
    }

    const tick = () => {
      if (!inView || document.hidden) {
        rafId = 0
        resetWrappers()
        return
      }
      const v = velocityRef.current
      if (Math.abs(v) < 0.04) {
        resetWrappers()
        rafId = 0
        return
      }
      const giantSkew = computeVelocitySkewDeg(v, SCENE_VELOCITY_CONFIG.giantMaxSkewDeg)
      const giantScale = computeVelocityScaleX(v, SCENE_VELOCITY_CONFIG.giantMaxScaleX)
      const giantTransform = `skewY(${giantSkew.toFixed(2)}deg) scaleX(${giantScale.toFixed(4)})`
      for (const el of giantWrappers) {
        el.style.transform = giantTransform
      }

      const headingSkew = computeVelocitySkewDeg(v, SCENE_VELOCITY_CONFIG.headingMaxSkewDeg)
      const headingScale = computeVelocityScaleX(v, SCENE_VELOCITY_CONFIG.headingMaxScaleX)
      const headingTransform = `skewY(${headingSkew.toFixed(2)}deg) scaleX(${headingScale.toFixed(4)})`
      for (const el of headingWrappers) {
        el.style.transform = headingTransform
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const startLoop = () => {
      if (rafId !== 0 || !inView || document.hidden) return
      rafId = window.requestAnimationFrame(tick)
    }

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? false
        if (inView && Math.abs(velocityRef.current) >= 0.04) {
          startLoop()
        } else if (!inView) {
          stopLoop()
          resetWrappers()
        }
      },
      { threshold: 0.02 },
    )
    observer.observe(section)

    const onScrollWake = () => {
      if (inView && !document.hidden) {
        startLoop()
      }
    }
    window.addEventListener('scroll', onScrollWake, { passive: true })

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop()
        resetWrappers()
      } else if (inView && Math.abs(velocityRef.current) >= 0.04) {
        startLoop()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      stopLoop()
      observer.disconnect()
      window.removeEventListener('scroll', onScrollWake)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      resetWrappers()
    }
  }, [reducedMotion, velocityRef])

  const activeScenePalette = SCENES[activeIndex]?.palette ?? SCENES[0].palette

  return (
    <div className="w-full">
      <section
        id="scenes"
        ref={sectionRef}
        data-testid="scroll-scenes"
        data-cursor-enabled={cursorEnabled ? 'true' : 'false'}
        data-active-scene={SCENES[activeIndex]?.id ?? 'tech'}
        className="relative h-svh w-full overflow-hidden border-t border-line bg-base"
      >
        <SceneFieldBackdrop
          targetProgressRef={targetProgressRef}
          activeIndex={activeIndex}
          reducedMotion={false}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px transition-colors duration-700"
          style={{ backgroundColor: `${activeScenePalette.warm}88` }}
        />

        <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-6 pt-16 pb-4 md:px-12 md:pt-20 md:pb-6">
          <div
            role="tablist"
            aria-label="Scenes"
            className="relative z-20 flex shrink-0 items-center justify-between border-b border-ink/10 pb-0"
          >
            <div className="flex items-center gap-5 sm:gap-8">
              {SCENES.map((scene, index) => {
                const isActive = index === activeIndex
                return (
                  <button
                    key={scene.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`${scene.palette.indexLabel} ${scene.heading} scene`}
                    onClick={() => scrollToScene(index)}
                    className={`group relative flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap py-2 font-sans text-xs tracking-wide transition-colors duration-200 ${
                      isActive ? 'text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className={`font-display tabular-nums transition-colors ${
                        isActive ? 'text-accent' : 'text-muted group-hover:text-ink'
                      }`}
                    >
                      {scene.palette.indexLabel}
                    </span>
                    <span className="hidden sm:inline">{scene.heading}</span>
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 -bottom-px h-px transition-all duration-200 ${
                        isActive
                          ? 'scale-x-100 bg-accent opacity-100'
                          : 'scale-x-0 bg-ink/40 opacity-0 group-hover:scale-x-100 group-hover:opacity-60'
                      }`}
                    />
                  </button>
                )
              })}
            </div>

            <span className="hidden font-display text-xs tabular-nums tracking-[0.08em] text-muted sm:inline">
              {activeScenePalette.indexLabel} / 04
            </span>
          </div>

          <div className="relative min-h-0 flex-1 w-full">
            {SCENES.map((scene, index) => (
              <div
                key={scene.id}
                ref={(el) => {
                  sceneRefs.current[index] = el
                }}
                aria-hidden={index !== activeIndex}
                className={`absolute inset-0 flex items-center overflow-x-clip overflow-y-visible ${
                  index === activeIndex ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                <SceneBody
                  scene={scene}
                  active={index === activeIndex}
                  reducedMotion={false}
                  cursorEnabled={cursorEnabled}
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
