import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { gsap, ScrollTrigger } from '../lib/gsap'
import { lockLenisScroll, unlockLenisScroll } from '../lib/lenis'
import { EYE_SHADER_TIMING } from '../utils/asciiEyeShader'
import {
  createBootTimeline,
  evaluateBootFrame,
  type BootTone,
} from '../utils/bootSequence'
import {
  computeWordmarkMorphTransform,
  CUTSCENE_LINES,
  pickCutsceneLine,
} from '../utils/introLoader'
import {
  buildFallbackAsciiEyeSplit,
  type AsciiEyeSplitPayload,
} from '../utils/telemetryField'
import {
  AsciiEyeCanvas,
  type AsciiEyeCanvasHandle,
} from './AsciiEyeCanvas'

interface IntroLoaderProps {
  onMorphStart: (eyeSplit: AsciiEyeSplitPayload | null) => void
  onComplete: () => void
}

type IntroStage = 'boot' | 'cutscene' | 'morphing'

const CUTSCENE_HOLD_MS = Math.round(EYE_SHADER_TIMING.totalCutsceneSec * 1000)
const FONT_SAFETY_TIMEOUT_MS = 3500

const BOOT_TONE_CLASS: Record<BootTone, string> = {
  primary: 'text-[#e6edf3]',
  muted: 'text-[#8b949e]',
  ok: 'text-[#7ee787]',
  info: 'text-[#79c0ff]',
  warn: 'text-[#ffa657]',
  dim: 'text-[#52525b]',
}

export function IntroLoader({ onMorphStart, onComplete }: IntroLoaderProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const bootWrapRef = useRef<HTMLDivElement>(null)
  const topSlotRef = useRef<HTMLDivElement>(null)
  const graffitiRef = useRef<HTMLSpanElement>(null)
  const dotoMorphRef = useRef<HTMLSpanElement>(null)
  const eyeWrapRef = useRef<HTMLDivElement>(null)
  const eyeCanvasRef = useRef<AsciiEyeCanvasHandle>(null)
  const footerRef = useRef<HTMLDivElement>(null)

  const [cutsceneLine] = useState<string>(() => pickCutsceneLine(CUTSCENE_LINES))
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  const [stage, setStage] = useState<IntroStage>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'cutscene'
      : 'boot',
  )
  const [bootElapsedSec, setBootElapsedSec] = useState(0)
  const [fontsReady, setFontsReady] = useState(false)
  const [cutsceneHoldElapsed, setCutsceneHoldElapsed] = useState(false)
  const [graffitiFontSizePx, setGraffitiFontSizePx] = useState<number | null>(null)

  const bootTimeline = useMemo(() => createBootTimeline(42), [])

  const morphStartedRef = useRef(false)
  const graffitiRevealedRef = useRef(false)
  const mountTimeRef = useRef<number>(0)
  const callbacksRef = useRef({ onMorphStart, onComplete })

  useEffect(() => {
    mountTimeRef.current = performance.now()
  }, [])

  useEffect(() => {
    callbacksRef.current = { onMorphStart, onComplete }
  }, [onMorphStart, onComplete])

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  // Lock page vertical scroll while intro is active without shifting scrollbar gutter
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    lockLenisScroll()

    return () => {
      document.body.style.overflow = previousOverflow
      unlockLenisScroll()
      window.requestAnimationFrame(() => {
        ScrollTrigger.refresh()
      })
    }
  }, [])

  // Preload required webfonts from t=0 + safety fallback timeout
  useEffect(() => {
    let active = true

    const preload = async () => {
      if (typeof document === 'undefined' || !('fonts' in document)) {
        return
      }
      await Promise.allSettled([
        document.fonts.ready,
        document.fonts.load('400 72px "Sedgwick Ave Display"'),
        document.fonts.load('300 48px "Doto Variable"'),
        document.fonts.load('400 16px "Bricolage Grotesque Variable"'),
      ])
    }

    const timeoutId = window.setTimeout(() => {
      if (active) setFontsReady(true)
    }, FONT_SAFETY_TIMEOUT_MS)

    void preload().then(() => {
      if (!active) return
      window.clearTimeout(timeoutId)
      setFontsReady(true)
    })

    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [])

  // Drive the Linux boot sequence at ~24fps until blackout completes, then enter cutscene
  useEffect(() => {
    if (stage !== 'boot') return

    const startTime = performance.now()
    let lastRenderTime = startTime
    let rafId = 0

    const tick = (now: number) => {
      const elapsedSec = (now - startTime) / 1000
      if (elapsedSec >= bootTimeline.totalSec) {
        setBootElapsedSec(bootTimeline.totalSec)
        setStage('cutscene')
        return
      }

      if (now - lastRenderTime >= 40) {
        lastRenderTime = now
        setBootElapsedSec(elapsedSec)
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [stage, bootTimeline])

  // Minimum cutscene hold timer (~3.6s once cutscene begins)
  useEffect(() => {
    if (stage !== 'cutscene' || reducedMotion) return
    const timer = window.setTimeout(() => {
      setCutsceneHoldElapsed(true)
    }, CUTSCENE_HOLD_MS)

    return () => window.clearTimeout(timer)
  }, [stage, reducedMotion])

  // Fit the bold graffiti wordmark across the top width with zero horizontal overflow
  const fitGraffitiWordmark = useCallback(() => {
    const slot = topSlotRef.current
    const el = graffitiRef.current
    if (!slot || !el) return

    const targetWidth = Math.max(200, slot.clientWidth * 0.92)
    const probeFontSize = 100
    const prevFontSize = el.style.fontSize
    const prevTransform = el.style.transform
    el.style.fontSize = `${probeFontSize}px`
    el.style.transform = 'none'

    const naturalWidth = Math.max(1, el.scrollWidth)
    el.style.fontSize = prevFontSize
    el.style.transform = prevTransform

    const fittedSize = Math.max(
      24,
      Math.min(188, Math.floor((targetWidth / naturalWidth) * probeFontSize)),
    )
    setGraffitiFontSizePx(fittedSize)
  }, [])

  useLayoutEffect(() => {
    if (stage === 'boot') return
    fitGraffitiWordmark()
    window.addEventListener('resize', fitGraffitiWordmark)
    return () => window.removeEventListener('resize', fitGraffitiWordmark)
  }, [stage, fitGraffitiWordmark, fontsReady])

  // Reveal graffiti + eye + bottom cutscene line out of the blackout once fonts are ready
  useEffect(() => {
    if (stage !== 'cutscene' || !fontsReady || graffitiRevealedRef.current) return
    graffitiRevealedRef.current = true
    fitGraffitiWordmark()

    const graffitiEl = graffitiRef.current
    const eyeEl = eyeWrapRef.current
    const footerEl = footerRef.current

    if (reducedMotion) {
      if (graffitiEl) gsap.set(graffitiEl, { opacity: 1, clipPath: 'inset(0 0% 0 0)' })
      if (eyeEl) gsap.set(eyeEl, { opacity: 1, y: 0 })
      if (footerEl) gsap.set(footerEl, { opacity: 1, y: 0 })
      return
    }

    const tl = gsap.timeline()
    if (graffitiEl) {
      tl.fromTo(
        graffitiEl,
        { opacity: 0, y: -14, clipPath: 'inset(0 100% 0 0)' },
        {
          opacity: 1,
          y: 0,
          clipPath: 'inset(0 0% 0 0)',
          duration: 0.7,
          ease: 'power3.out',
        },
        0,
      )
    }
    if (eyeEl) {
      tl.fromTo(
        eyeEl,
        { opacity: 0, scale: 0.96 },
        { opacity: 1, scale: 1, duration: 0.55, ease: 'power2.out' },
        0.18,
      )
    }
    if (footerEl) {
      tl.fromTo(
        footerEl,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' },
        0.28,
      )
    }
  }, [stage, fontsReady, fitGraffitiWordmark, reducedMotion])

  const triggerMorph = useCallback(() => {
    if (morphStartedRef.current) return
    morphStartedRef.current = true
    const eyeSplit = reducedMotion
      ? null
      : (eyeCanvasRef.current?.captureEyeSplit() ??
        buildFallbackAsciiEyeSplit(window.innerWidth, window.innerHeight))
    setStage('morphing')
    callbacksRef.current.onMorphStart(eyeSplit)

    const rootEl = rootRef.current
    const backdropEl = backdropRef.current
    const graffitiEl = graffitiRef.current
    const dotoEl = dotoMorphRef.current
    const eyeEl = eyeWrapRef.current
    const footerEl = footerRef.current
    const heroTarget = document.querySelector<HTMLElement>('[data-hero-wordmark]')

    const heroRect = heroTarget?.getBoundingClientRect() ?? null
    const graffitiRect = graffitiEl?.getBoundingClientRect() ?? null
    const heroVisible =
      heroRect !== null &&
      heroRect.width > 0 &&
      heroRect.bottom > 0 &&
      heroRect.top < window.innerHeight &&
      window.scrollY <= 20

    if (
      reducedMotion ||
      !heroTarget ||
      !heroVisible ||
      !graffitiEl ||
      !dotoEl ||
      !graffitiRect ||
      graffitiRect.width <= 0 ||
      !heroRect
    ) {
      if (!rootEl) {
        callbacksRef.current.onComplete()
        return
      }
      gsap.to(rootEl, {
        opacity: 0,
        duration: reducedMotion ? 0.16 : 0.28,
        ease: 'power2.out',
        onComplete: () => {
          callbacksRef.current.onComplete()
        },
      })
      return
    }

    const computedHero = window.getComputedStyle(heroTarget)
    const firstChar = heroTarget.firstElementChild
    const computedChar = firstChar ? window.getComputedStyle(firstChar) : null
    const variationSettings =
      computedChar?.fontVariationSettings && computedChar.fontVariationSettings !== 'normal'
        ? computedChar.fontVariationSettings
        : '"wght" 300'

    Object.assign(dotoEl.style, {
      left: `${heroRect.left}px`,
      top: `${heroRect.top}px`,
      width: `${heroRect.width}px`,
      height: `${heroRect.height}px`,
      fontFamily: computedHero.fontFamily,
      fontSize: computedHero.fontSize,
      fontWeight: computedHero.fontWeight,
      lineHeight: computedHero.lineHeight,
      letterSpacing: computedHero.letterSpacing,
      fontVariationSettings: variationSettings,
      transformOrigin: 'center center',
    })

    const { dx, dy, scale } = computeWordmarkMorphTransform(graffitiRect, heroRect)

    const tl = gsap.timeline({
      onComplete: () => {
        callbacksRef.current.onComplete()
      },
    })

    if (backdropEl) {
      tl.to(backdropEl, { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0)
    }
    if (eyeEl) {
      tl.to(eyeEl, { opacity: 0, duration: 0.08, ease: 'none' }, 0)
    }
    if (footerEl) {
      tl.to(footerEl, { opacity: 0, y: 12, duration: 0.24, ease: 'power2.out' }, 0)
    }

    tl.set(graffitiEl, {
      transformOrigin: 'center center',
      clipPath: 'inset(0 0% 0 0)',
    })
      .to(
        graffitiEl,
        {
          x: dx,
          y: dy,
          scale,
          opacity: 0,
          duration: 0.76,
          ease: 'power3.inOut',
        },
        0,
      )
      .fromTo(
        dotoEl,
        {
          x: -dx,
          y: -dy,
          scale: 1 / scale,
          opacity: 0,
        },
        {
          x: 0,
          y: 0,
          scale: 1,
          opacity: 0.34,
          duration: 0.76,
          ease: 'power3.inOut',
        },
        0,
      )
  }, [reducedMotion])

  // Auto-trigger morph once cutscene completes and fonts are ready
  const holdSatisfied = reducedMotion || cutsceneHoldElapsed
  useEffect(() => {
    if (stage === 'cutscene' && fontsReady && holdSatisfied) {
      triggerMorph()
    }
  }, [stage, fontsReady, holdSatisfied, triggerMorph])

  // Allow user click or keydown to skip cleanly once fonts are loaded (or 1.0s min guard)
  const handleSkip = useCallback(() => {
    if (morphStartedRef.current) return
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (!fontsReady && now - mountTimeRef.current < 1000) return
    triggerMorph()
  }, [fontsReady, triggerMorph])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      handleSkip()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSkip])

  const bootFrame =
    stage === 'boot' ? evaluateBootFrame(bootTimeline, bootElapsedSec) : null

  return (
    <div
      ref={rootRef}
      data-testid="intro-loader"
      data-phase={stage}
      data-boot-subphase={bootFrame?.phase ?? 'none'}
      aria-busy={stage !== 'morphing'}
      onClick={handleSkip}
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden select-none px-4 pt-6 pb-8 sm:px-8 sm:pt-8 sm:pb-10 ${
        stage === 'morphing' ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-base"
      />

      {stage === 'boot' && bootFrame ? (
        <div
          ref={bootWrapRef}
          data-testid="intro-boot-terminal"
          className="relative z-10 mx-auto flex h-full w-full max-w-4xl flex-col justify-between font-mono text-[clamp(10px,2.2vw,13px)] leading-[1.48]"
        >
          {bootFrame.phase === 'blackout' ? (
            <div aria-hidden="true" className="flex-1" />
          ) : (
            <div className="flex-1 overflow-hidden">
              {bootFrame.phase === 'log' ? (
                <div className="space-y-0.5">
                  {bootFrame.logLines.map((segments, lineIdx) => (
                    <div
                      key={lineIdx}
                      className="whitespace-pre-wrap break-words"
                    >
                      {segments.map((seg, segIdx) => (
                        <span key={segIdx} className={BOOT_TONE_CLASS[seg.tone]}>
                          {seg.text}
                        </span>
                      ))}
                    </div>
                  ))}
                  {bootFrame.cursorVisible ? (
                    <div className={BOOT_TONE_CLASS.primary}>_</div>
                  ) : null}
                </div>
              ) : (
                <div className="pt-2 space-y-0.5">
                  {bootFrame.loginLines.map((line, lineIdx) => (
                    <div
                      key={lineIdx}
                      className="min-h-[1.48em] whitespace-pre-wrap break-words"
                    >
                      {line.segments.map((seg, segIdx) => (
                        <span key={segIdx} className={BOOT_TONE_CLASS[seg.tone]}>
                          {seg.text}
                        </span>
                      ))}
                      {line.hasCursor && bootFrame.cursorVisible ? (
                        <span aria-hidden="true" className={BOOT_TONE_CLASS.primary}>
                          █
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {bootFrame.phase !== 'blackout' ? (
            <div className="pt-3 text-center">
              <span className="font-mono text-[10px] tracking-[0.2em] text-muted/55 uppercase">
                click or press any key to skip
              </span>
            </div>
          ) : null}
        </div>
      ) : (
        <>
          {/* Top bold graffiti wordmark covering top width of viewport */}
          <div
            ref={topSlotRef}
            className="relative z-10 flex w-full shrink-0 items-start justify-center px-2 pt-2"
          >
            <span
              ref={graffitiRef}
              data-testid="intro-graffiti-wordmark"
              style={{
                fontSize: graffitiFontSizePx
                  ? `${graffitiFontSizePx}px`
                  : 'clamp(2.25rem, 11.2vw, 10rem)',
                opacity: 0,
              }}
              className="inline-block whitespace-nowrap text-center font-graffiti leading-[1.02] tracking-[0.02em] text-ink will-change-transform"
            >
              vix2powered
            </span>
          </div>

          {/* Center strictly black & white procedural ASCII eye */}
          <div
            ref={eyeWrapRef}
            data-testid="intro-ascii-eye"
            style={{ opacity: 0 }}
            className="relative z-10 my-auto flex w-full flex-1 items-center justify-center"
          >
            <AsciiEyeCanvas
              ref={eyeCanvasRef}
              paused={stage !== 'cutscene'}
              reducedMotion={reducedMotion}
            />
          </div>

          {/* Bottom randomized cutscene text + quiet skip hint */}
          <div
            ref={footerRef}
            data-testid="intro-cutscene-footer"
            style={{ opacity: 0 }}
            className="relative z-10 mx-auto flex w-full max-w-2xl shrink-0 flex-col items-center gap-2 text-center"
          >
            <p
              data-testid="intro-cutscene-line"
              className="font-sans text-sm tracking-wide text-ink/90 sm:text-[1rem]"
            >
              {cutsceneLine}
            </p>
            <span className="font-mono text-[10px] tracking-[0.2em] text-muted/65 uppercase">
              click or press any key to skip
            </span>
          </div>
        </>
      )}

      {/* Fixed morph clone in Doto font landing cleanly on the hero wordmark */}
      <span
        ref={dotoMorphRef}
        aria-hidden="true"
        data-testid="intro-doto-morph"
        style={{ opacity: 0 }}
        className="pointer-events-none fixed z-20 inline-block whitespace-nowrap text-left text-ink will-change-transform"
      >
        vix2powered
      </span>
    </div>
  )
}
