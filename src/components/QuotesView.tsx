import { useGSAP } from '@gsap/react'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { QUOTES, type QuoteEntry } from '../data/quotes'
import { gsap } from '../lib/gsap'
import {
  computePressureLayerVisualsInto,
  computePressureTargetsInto,
  computeQuoteDisplayTypography,
  createCharSpringStates,
  createPressureScratch,
  createPressureTargetArray,
  formatQuoteVariationSettings,
  PRESSURE_TEXT_CONFIG,
  scalePressureConfigForFontSize,
  splitQuoteWords,
  stepPressureSprings,
  type CharRestMetric,
  type CharSpringState,
  type PressureCharTarget,
  type PressureLayerVisuals,
  type PressureScratch,
  type PressureTextConfig,
} from '../utils/pressureText'
import { useCursorInteractionsEnabled } from '../utils/useCursorInteractions'

interface MeasuredSlot extends CharRestMetric {
  baseEl: HTMLSpanElement
  accentEl: HTMLSpanElement
  wasActive: boolean
}

interface RowRuntime {
  index: number
  rowEl: HTMLElement
  stageEl: HTMLQuoteElement
  stageDocLeft: number
  stageDocTop: number
  chars: MeasuredSlot[]
  targets: PressureCharTarget[]
  springs: CharSpringState[]
  scratch: PressureScratch
  config: PressureTextConfig
  pointerX: number
  pointerY: number
  targetPointerX: number
  targetPointerY: number
  hoverBlend: number
  targetHoverBlend: number
  promoted: boolean
  settled: boolean
}

interface KineticQuoteRowProps {
  quote: QuoteEntry
  index: number
  reducedMotion: boolean
  registerRow: (index: number, rowEl: HTMLElement | null, stageEl: HTMLQuoteElement | null) => void
  onEntranceComplete: () => void
}

const REST_VARIATION_SETTINGS = formatQuoteVariationSettings(
  PRESSURE_TEXT_CONFIG.restWeight,
  PRESSURE_TEXT_CONFIG.restWidth,
  PRESSURE_TEXT_CONFIG.opsz,
)

const ACTIVE_VARIATION_SETTINGS = formatQuoteVariationSettings(
  PRESSURE_TEXT_CONFIG.activeWeight,
  PRESSURE_TEXT_CONFIG.activeWidth,
  PRESSURE_TEXT_CONFIG.opsz,
)

const BASE_LAYER_STYLE = {
  fontWeight: PRESSURE_TEXT_CONFIG.restWeight,
  fontStretch: `${PRESSURE_TEXT_CONFIG.restWidth}%`,
  fontVariationSettings: REST_VARIATION_SETTINGS,
} as const

const ACCENT_LAYER_STYLE = {
  fontWeight: PRESSURE_TEXT_CONFIG.activeWeight,
  fontStretch: `${PRESSURE_TEXT_CONFIG.activeWidth}%`,
  fontVariationSettings: ACTIVE_VARIATION_SETTINGS,
} as const

const KineticQuoteRow = memo(function KineticQuoteRow({
  quote,
  index,
  reducedMotion,
  registerRow,
  onEntranceComplete,
}: KineticQuoteRowProps) {
  const rowRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLQuoteElement>(null)

  const words = useMemo(() => splitQuoteWords(quote.text), [quote.text])
  const stageStyle = useMemo(() => {
    const typography = computeQuoteDisplayTypography(quote.text)
    return {
      ...BASE_LAYER_STYLE,
      fontSize: typography.fontSize,
      lineHeight: typography.lineHeight,
      letterSpacing: `${typography.letterSpacingEm}em`,
    }
  }, [quote.text])

  useEffect(() => {
    registerRow(index, rowRef.current, stageRef.current)
    return () => {
      registerRow(index, null, null)
    }
  }, [index, registerRow])

  useGSAP(
    () => {
      const row = rowRef.current
      if (!row) return

      const wordEls = Array.from(row.querySelectorAll<HTMLElement>('[data-kinetic-word]'))
      if (reducedMotion) {
        gsap.set(wordEls, { clearProps: 'opacity,transform' })
        onEntranceComplete()
        return
      }

      let hasPlayed = false
      const playEntrance = () => {
        if (hasPlayed) return
        hasPlayed = true
        gsap.fromTo(
          wordEls,
          { opacity: 0.14, y: 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.56,
            stagger: 0.018,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            onComplete: onEntranceComplete,
          },
        )
      }

      if (typeof IntersectionObserver === 'undefined') {
        playEntrance()
        return
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) {
            playEntrance()
            observer.disconnect()
          }
        },
        { threshold: 0.06, rootMargin: '0px 0px -4% 0px' },
      )
      observer.observe(row)

      return () => {
        observer.disconnect()
      }
    },
    { scope: rowRef, dependencies: [reducedMotion, onEntranceComplete], revertOnUpdate: true },
  )

  return (
    <figure
      ref={rowRef}
      data-testid="quote-entry"
      data-quote-index={index}
      className="grid grid-cols-1 gap-4 py-9 transition-opacity duration-200 md:grid-cols-12 md:items-baseline md:gap-8 md:py-12"
    >
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 md:col-span-3 md:block">
        <span className="font-sans text-xs font-medium tabular-nums tracking-wider text-[#ef3e46]">
          {String(index + 1).padStart(2, '0')}
        </span>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted/85 md:mt-2 md:block">
          {quote.context && <span className="text-ink/80">{quote.context}</span>}
          {quote.context && (
            <span aria-hidden="true" className="text-ink/25 md:hidden">
              ·
            </span>
          )}
          <span className="text-ink/72 md:mt-1 md:block">{quote.attribution}</span>
        </div>
      </figcaption>

      <blockquote
        ref={stageRef}
        data-testid="quote-pressure-stage"
        className="relative m-0 select-none font-sans text-ink md:col-span-9"
        style={stageStyle}
      >
        <span className="sr-only">{quote.text}</span>
        <span aria-hidden="true" className="inline">
          <span
            data-kinetic-word
            data-pressure-slot
            className="relative mr-[0.22em] inline-block text-[0.78em] [contain:layout_style]"
          >
            <span aria-hidden="true" className="invisible whitespace-pre">
              &ldquo;
            </span>
            <span
              data-pressure-base
              className="pointer-events-none absolute inset-0 flex items-baseline justify-center whitespace-pre text-[#ef3e46]/70"
            >
              &ldquo;
            </span>
            <span
              data-pressure-accent
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-baseline justify-center whitespace-pre text-[#ef3e46]/90 opacity-0"
              style={ACCENT_LAYER_STYLE}
            >
              &ldquo;
            </span>
          </span>
          {words.map((wordToken, wIdx) => (
            <span key={`${quote.id}-w-${wIdx}`} className="inline">
              <span data-kinetic-word className="inline-block whitespace-nowrap">
                {wordToken.chars.map((ch, cIdx) => (
                  <span
                    key={`${quote.id}-c-${wIdx}-${cIdx}`}
                    data-pressure-slot
                    className="relative inline-block [contain:layout_style]"
                  >
                    <span aria-hidden="true" className="invisible whitespace-pre">
                      {ch}
                    </span>
                    <span
                      data-pressure-base
                      className="pointer-events-none absolute inset-0 flex items-baseline justify-center whitespace-pre text-ink"
                    >
                      {ch}
                    </span>
                    <span
                      data-pressure-accent
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-baseline justify-center whitespace-pre text-[#ef3e46] opacity-0"
                      style={ACCENT_LAYER_STYLE}
                    >
                      {ch}
                    </span>
                  </span>
                ))}
              </span>
              {wordToken.trailingSpace ? ' ' : null}
            </span>
          ))}
          <span
            data-kinetic-word
            data-pressure-slot
            className="relative ml-[0.14em] inline-block text-[0.78em] [contain:layout_style]"
          >
            <span aria-hidden="true" className="invisible whitespace-pre">
              &rdquo;
            </span>
            <span
              data-pressure-base
              className="pointer-events-none absolute inset-0 flex items-baseline justify-center whitespace-pre text-[#ef3e46]/70"
            >
              &rdquo;
            </span>
            <span
              data-pressure-accent
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-baseline justify-center whitespace-pre text-[#ef3e46]/90 opacity-0"
              style={ACCENT_LAYER_STYLE}
            >
              &rdquo;
            </span>
          </span>
        </span>
      </blockquote>
    </figure>
  )
})

function setRowPromoted(row: RowRuntime, promoted: boolean) {
  if (row.promoted === promoted) return
  row.promoted = promoted
  const value = promoted ? 'transform, opacity' : ''
  for (let i = 0; i < row.chars.length; i += 1) {
    const ch = row.chars[i]
    ch.baseEl.style.willChange = value
    ch.accentEl.style.willChange = value
  }
}

function clearRowCharStyles(row: RowRuntime) {
  for (let i = 0; i < row.chars.length; i += 1) {
    const ch = row.chars[i]
    if (!ch.wasActive) continue
    ch.wasActive = false
    ch.baseEl.style.transform = ''
    ch.baseEl.style.opacity = ''
    ch.accentEl.style.transform = ''
    ch.accentEl.style.opacity = ''
  }
  setRowPromoted(row, false)
}

const VISUALS_SCRATCH: PressureLayerVisuals = {
  baseOpacity: 1,
  accentOpacity: 0,
  baseScaleX: 1,
  baseScaleY: 1,
  accentScaleX: 0.86,
  accentScaleY: 0.98,
}

function renderRowSprings(row: RowRuntime) {
  const { chars, springs } = row
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]
    const state = springs[i]
    const atRest =
      Math.abs(state.tx) < 0.01 &&
      Math.abs(state.ty) < 0.01 &&
      state.intensity < 0.002

    if (atRest) {
      if (ch.wasActive) {
        ch.wasActive = false
        ch.baseEl.style.transform = ''
        ch.baseEl.style.opacity = ''
        ch.accentEl.style.transform = ''
        ch.accentEl.style.opacity = ''
      }
      continue
    }

    ch.wasActive = true
    const visuals = computePressureLayerVisualsInto(state.intensity, VISUALS_SCRATCH)
    const tx = state.tx.toFixed(2)
    const ty = state.ty.toFixed(2)

    ch.baseEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${visuals.baseScaleX.toFixed(3)}, ${visuals.baseScaleY.toFixed(3)})`
    ch.baseEl.style.opacity = visuals.baseOpacity.toFixed(3)

    if (visuals.accentOpacity > 0.002) {
      ch.accentEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${visuals.accentScaleX.toFixed(3)}, ${visuals.accentScaleY.toFixed(3)})`
      ch.accentEl.style.opacity = visuals.accentOpacity.toFixed(3)
    } else if (ch.accentEl.style.opacity !== '') {
      ch.accentEl.style.transform = ''
      ch.accentEl.style.opacity = ''
    }
  }
}

export function QuotesView() {
  const sectionRef = useRef<HTMLElement>(null)
  const rowDomRefs = useRef<Array<{ rowEl: HTMLElement | null; stageEl: HTMLQuoteElement | null }>>([])
  const slotsDirtyRef = useRef(true)
  const offsetsDirtyRef = useRef(true)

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

  const registerRow = useCallback(
    (index: number, rowEl: HTMLElement | null, stageEl: HTMLQuoteElement | null) => {
      rowDomRefs.current[index] = { rowEl, stageEl }
      slotsDirtyRef.current = true
      offsetsDirtyRef.current = true
    },
    [],
  )

  const handleEntranceComplete = useCallback(() => {
    offsetsDirtyRef.current = true
  }, [])

  // Single rAF controller across all quote rows using cached geometry and direct DOM refs
  useEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const rows: Array<RowRuntime | null> = QUOTES.map((_, idx) => {
      const entry = rowDomRefs.current[idx]
      if (!entry?.rowEl || !entry.stageEl) return null
      return {
        index: idx,
        rowEl: entry.rowEl,
        stageEl: entry.stageEl,
        stageDocLeft: 0,
        stageDocTop: 0,
        chars: [],
        targets: [],
        springs: [],
        scratch: createPressureScratch(0),
        config: PRESSURE_TEXT_CONFIG,
        pointerX: 0,
        pointerY: 0,
        targetPointerX: 0,
        targetPointerY: 0,
        hoverBlend: 0,
        targetHoverBlend: 0,
        promoted: false,
        settled: true,
      }
    })

    const resetRowDimming = () => {
      for (const row of rows) {
        if (row) row.rowEl.style.opacity = ''
      }
    }

    if (reducedMotion || !cursorEnabled) {
      resetRowDimming()
      for (const row of rows) {
        if (!row) continue
        const baseEls = row.stageEl.querySelectorAll<HTMLSpanElement>('[data-pressure-base]')
        const accentEls = row.stageEl.querySelectorAll<HTMLSpanElement>('[data-pressure-accent]')
        for (const el of baseEls) {
          el.style.transform = ''
          el.style.opacity = ''
          el.style.willChange = ''
        }
        for (const el of accentEls) {
          el.style.transform = ''
          el.style.opacity = ''
          el.style.willChange = ''
        }
      }
      return
    }

    let cancelled = false
    let rafId = 0
    let activeRowIndex: number | null = null
    let isInView = true
    let lastTime = performance.now()

    const measureRow = (row: RowRuntime) => {
      const stageRect = row.stageEl.getBoundingClientRect()
      row.stageDocLeft = stageRect.left + window.scrollX
      row.stageDocTop = stageRect.top + window.scrollY
      const fontSizePx = Number.parseFloat(window.getComputedStyle(row.stageEl).fontSize)
      row.config = scalePressureConfigForFontSize(fontSizePx)

      const slotEls = row.stageEl.querySelectorAll<HTMLSpanElement>('[data-pressure-slot]')
      const measured: MeasuredSlot[] = []
      for (let i = 0; i < slotEls.length; i += 1) {
        const slotEl = slotEls[i]
        const baseEl = slotEl.querySelector<HTMLSpanElement>('[data-pressure-base]')
        const accentEl = slotEl.querySelector<HTMLSpanElement>('[data-pressure-accent]')
        if (!baseEl || !accentEl) continue
        const rect = slotEl.getBoundingClientRect()
        measured.push({
          baseEl,
          accentEl,
          wasActive: row.chars[i]?.wasActive ?? false,
          cx: rect.left - stageRect.left + rect.width * 0.5,
          cy: rect.top - stageRect.top + rect.height * 0.5,
          width: rect.width,
        })
      }

      row.chars = measured
      if (row.springs.length !== measured.length) {
        row.springs = createCharSpringStates(measured.length, row.config)
        row.targets = createPressureTargetArray(measured.length, row.config)
        row.scratch = createPressureScratch(measured.length)
      }
    }

    const measureAllRows = (includeSlots: boolean) => {
      for (const row of rows) {
        if (!row) continue
        if (includeSlots || row.chars.length === 0) {
          measureRow(row)
        } else {
          const stageRect = row.stageEl.getBoundingClientRect()
          row.stageDocLeft = stageRect.left + window.scrollX
          row.stageDocTop = stageRect.top + window.scrollY
        }
      }
      slotsDirtyRef.current = false
      offsetsDirtyRef.current = false
    }

    const syncGeometryIfNeeded = () => {
      if (slotsDirtyRef.current) {
        measureAllRows(true)
      } else if (offsetsDirtyRef.current) {
        measureAllRows(false)
      }
    }

    const updateRowDimming = (nextActiveIndex: number | null) => {
      if (activeRowIndex === nextActiveIndex) return
      activeRowIndex = nextActiveIndex
      for (const row of rows) {
        if (!row) continue
        row.rowEl.style.opacity =
          nextActiveIndex !== null && nextActiveIndex !== row.index ? '0.45' : ''
      }
    }

    const pauseAndResetAll = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      updateRowDimming(null)
      for (const row of rows) {
        if (!row) continue
        row.targetHoverBlend = 0
        row.hoverBlend = 0
        row.springs = createCharSpringStates(row.chars.length)
        row.settled = true
        clearRowCharStyles(row)
      }
    }

    const tick = (now: number) => {
      if (cancelled || !isInView || document.hidden) {
        rafId = 0
        return
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const posEase = 1 - Math.exp(-dt * 20)
      let anyAnimating = false

      for (let r = 0; r < rows.length; r += 1) {
        const row = rows[r]
        if (!row) continue
        if (row.targetHoverBlend === 0 && row.hoverBlend === 0 && row.settled) {
          continue
        }

        const blendEase =
          1 - Math.exp(-dt * (row.targetHoverBlend > row.hoverBlend ? 16 : 11))
        row.pointerX += (row.targetPointerX - row.pointerX) * posEase
        row.pointerY += (row.targetPointerY - row.pointerY) * posEase
        row.hoverBlend += (row.targetHoverBlend - row.hoverBlend) * blendEase

        if (Math.abs(row.targetHoverBlend - row.hoverBlend) < 0.002) {
          row.hoverBlend = row.targetHoverBlend
        }
        if (Math.abs(row.targetPointerX - row.pointerX) < 0.1) {
          row.pointerX = row.targetPointerX
        }
        if (Math.abs(row.targetPointerY - row.pointerY) < 0.1) {
          row.pointerY = row.targetPointerY
        }

        computePressureTargetsInto(
          row.chars,
          row.pointerX,
          row.pointerY,
          row.hoverBlend,
          row.targets,
          row.scratch,
          row.config,
        )
        const springsSettled = stepPressureSprings(row.springs, row.targets, dt, row.config)
        const pointerSettled =
          row.hoverBlend === row.targetHoverBlend &&
          row.pointerX === row.targetPointerX &&
          row.pointerY === row.targetPointerY

        row.settled = pointerSettled && springsSettled

        if (row.settled && row.targetHoverBlend === 0) {
          clearRowCharStyles(row)
        } else {
          renderRowSprings(row)
          anyAnimating = true
        }
      }

      if (!anyAnimating) {
        rafId = 0
        return
      }

      rafId = window.requestAnimationFrame(tick)
    }

    const ensureRunning = () => {
      if (cancelled || !isInView || document.hidden || rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    const getStageLocalPoint = (row: RowRuntime, event: PointerEvent) => ({
      x: event.clientX + window.scrollX - row.stageDocLeft,
      y: event.clientY + window.scrollY - row.stageDocTop,
    })

    const onRowPointerEnter = (row: RowRuntime, event: PointerEvent) => {
      if (!isInView || document.hidden) return
      syncGeometryIfNeeded()
      const { x, y } = getStageLocalPoint(row, event)
      if (row.hoverBlend < 0.02) {
        row.pointerX = x
        row.pointerY = y
      }
      row.targetPointerX = x
      row.targetPointerY = y
      row.targetHoverBlend = 1
      row.settled = false
      setRowPromoted(row, true)
      updateRowDimming(row.index)
      ensureRunning()
    }

    const onRowPointerMove = (row: RowRuntime, event: PointerEvent) => {
      if (!isInView || document.hidden) return
      if (row.chars.length === 0) {
        measureAllRows(true)
      }
      const { x, y } = getStageLocalPoint(row, event)
      row.targetPointerX = x
      row.targetPointerY = y
      if (row.targetHoverBlend === 0) {
        if (row.hoverBlend < 0.02) {
          row.pointerX = x
          row.pointerY = y
        }
        row.targetHoverBlend = 1
        setRowPromoted(row, true)
      }
      row.settled = false
      updateRowDimming(row.index)
      ensureRunning()
    }

    const onRowPointerLeave = (row: RowRuntime) => {
      row.targetHoverBlend = 0
      row.settled = false
      if (activeRowIndex === row.index) {
        updateRowDimming(null)
      }
      ensureRunning()
    }

    const onWindowBlur = () => {
      updateRowDimming(null)
      for (const row of rows) {
        if (!row) continue
        if (row.targetHoverBlend !== 0 || row.hoverBlend > 0) {
          row.targetHoverBlend = 0
          row.settled = false
        }
      }
      ensureRunning()
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseAndResetAll()
      }
    }

    const listeners: Array<{
      stageEl: HTMLQuoteElement
      enter: (e: PointerEvent) => void
      move: (e: PointerEvent) => void
      leave: () => void
    }> = []

    for (const row of rows) {
      if (!row) continue
      const enter = (e: PointerEvent) => onRowPointerEnter(row, e)
      const move = (e: PointerEvent) => onRowPointerMove(row, e)
      const leave = () => onRowPointerLeave(row)
      row.stageEl.addEventListener('pointerenter', enter)
      row.stageEl.addEventListener('pointermove', move)
      row.stageEl.addEventListener('pointerleave', leave)
      row.stageEl.addEventListener('pointercancel', leave)
      listeners.push({ stageEl: row.stageEl, enter, move, leave })
    }

    void document.fonts.ready.then(() => {
      if (cancelled) return
      measureAllRows(true)
    })

    let lastSectionWidth = section.clientWidth
    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        const nextWidth = section.clientWidth
        if (nextWidth !== lastSectionWidth) {
          lastSectionWidth = nextWidth
          slotsDirtyRef.current = true
        }
        offsetsDirtyRef.current = true
      })
      resizeObserver.observe(section)
      if (section.parentElement) {
        resizeObserver.observe(section.parentElement)
      }
    }

    let intersectionObserver: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0]
          if (!entry) return
          const nextInView = entry.isIntersecting
          if (nextInView === isInView) return
          isInView = nextInView
          if (!isInView) {
            pauseAndResetAll()
          } else {
            offsetsDirtyRef.current = true
          }
        },
        { threshold: 0, rootMargin: '80px 0px' },
      )
      intersectionObserver.observe(section)
    }

    window.addEventListener('blur', onWindowBlur)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      cancelled = true
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
      }
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      window.removeEventListener('blur', onWindowBlur)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      for (const item of listeners) {
        item.stageEl.removeEventListener('pointerenter', item.enter)
        item.stageEl.removeEventListener('pointermove', item.move)
        item.stageEl.removeEventListener('pointerleave', item.leave)
        item.stageEl.removeEventListener('pointercancel', item.leave)
      }
      resetRowDimming()
      for (const row of rows) {
        if (row) clearRowCharStyles(row)
      }
    }
  }, [cursorEnabled, reducedMotion])

  return (
    <section
      ref={sectionRef}
      id="quotes"
      data-testid="quotes-section"
      data-cursor-enabled={cursorEnabled ? 'true' : 'false'}
      className="scroll-mt-14 overflow-x-clip border-t border-line bg-base py-16 md:py-24"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-6 border-b border-ink/10 px-6 pb-8 md:px-12">
        <div>
          <h2 className="font-display text-[clamp(2.2rem,5vw,3.75rem)] leading-[0.9] tracking-tight text-ink">
            quotes
          </h2>
          <p className="mt-3 max-w-xl font-sans text-sm text-muted sm:text-[1rem]">
            Collected lines.
          </p>
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl px-6 md:px-12">
        <div className="divide-y divide-ink/10">
          {QUOTES.map((quote, index) => (
            <KineticQuoteRow
              key={quote.id}
              quote={quote}
              index={index}
              reducedMotion={reducedMotion}
              registerRow={registerRow}
              onEntranceComplete={handleEntranceComplete}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

