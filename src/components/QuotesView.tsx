import { useGSAP } from '@gsap/react'
import { useEffect, useMemo, useRef } from 'react'
import { QUOTES, type QuoteEntry } from '../data/quotes'
import { gsap, ScrollTrigger } from '../lib/gsap'
import {
  MOTION_EASE,
  SPLIT_MASK_DESCENDER_PADDING,
  splitWords,
  useReducedMotion,
} from '../lib/motion'
import { KineticSectionHeading } from './KineticSectionHeading'

const QUOTE_KEY_WORDS: Readonly<Record<string, string>> = {
  'q-01': 'number',
  'q-02': 'think',
  'q-03': 'know',
  'q-04': 'river',
}

const DIM_OPACITY = 0.2

function normalizeWordToken(raw: string | null): string {
  return (raw ?? '')
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '')
}

function getQuoteDisplayClass(text: string): string {
  const len = text.trim().length
  if (len <= 18) return 'text-[clamp(2.5rem,7.2vw,6.2rem)] leading-[1.04] tracking-[-0.03em]'
  if (len <= 32) return 'text-[clamp(2.25rem,5.8vw,5.1rem)] leading-[1.08] tracking-[-0.025em]'
  if (len <= 48) return 'text-[clamp(1.85rem,4.6vw,4rem)] leading-[1.12] tracking-[-0.02em]'
  return 'text-[clamp(1.65rem,3.9vw,3.35rem)] leading-[1.16] tracking-[-0.018em]'
}

function renderStaticHighlightedQuote(text: string, keyWord: string) {
  const parts = text.split(/(\s+)/)
  return parts.map((part, idx) => {
    if (/^\s+$/.test(part)) return part
    const normalized = normalizeWordToken(part)
    if (keyWord && normalized === keyWord) {
      const match = part.match(/^([^a-z0-9]*)([a-z0-9']+)([^a-z0-9]*)$/i)
      if (match) {
        return (
          <span key={idx}>
            {match[1]}
            <span className="font-display font-normal tracking-[0.02em] text-accent">
              {match[2]}
            </span>
            {match[3]}
          </span>
        )
      }
      return (
        <span key={idx} className="font-display font-normal tracking-[0.02em] text-accent">
          {part}
        </span>
      )
    }
    return <span key={idx}>{part}</span>
  })
}

interface QuoteBlockProps {
  quote: QuoteEntry
  index: number
  reducedMotion: boolean
}

function QuoteReadingBlock({ quote, index, reducedMotion }: QuoteBlockProps) {
  const blockRef = useRef<HTMLElement>(null)
  const stageContentRef = useRef<HTMLDivElement>(null)
  const quoteTextRef = useRef<HTMLQuoteElement>(null)
  const numeralRef = useRef<HTMLSpanElement>(null)
  const authorRef = useRef<HTMLElement>(null)

  const keyWord = QUOTE_KEY_WORDS[quote.id] ?? ''
  const displayIndex = String(index + 1).padStart(2, '0')
  const displaySizeClass = useMemo(() => getQuoteDisplayClass(quote.text), [quote.text])

  useGSAP(
    () => {
      const block = blockRef.current
      const stageContent = stageContentRef.current
      const quoteEl = quoteTextRef.current
      const numeralEl = numeralRef.current
      const authorEl = authorRef.current
      if (!block || !quoteEl || reducedMotion) return

      const split = splitWords(quoteEl, {
        wordsClass: 'inline-block will-change-auto',
      })
      const words = split.words
      if (words.length === 0) {
        return () => {
          split.revert()
        }
      }

      let keyWordEl: HTMLElement | null = null
      let keyWordIndex = -1

      words.forEach((wordEl, idx) => {
        wordEl.style.paddingBottom = SPLIT_MASK_DESCENDER_PADDING.bottom
        wordEl.style.marginBottom = SPLIT_MASK_DESCENDER_PADDING.marginBottom

        const normalized = normalizeWordToken(wordEl.textContent)
        if (keyWord && keyWordIndex === -1 && normalized === keyWord) {
          keyWordIndex = idx
          // Keep trailing punctuation unstyled while accenting the word itself in red Doto
          const raw = wordEl.textContent ?? ''
          const match = raw.match(/^([^a-z0-9]*)([a-z0-9']+)([^a-z0-9]*)$/i)
          if (match) {
            wordEl.textContent = ''
            if (match[1]) wordEl.appendChild(document.createTextNode(match[1]))
            const accentSpan = document.createElement('span')
            accentSpan.textContent = match[2]
            accentSpan.className = 'inline-block px-[0.04em] font-display font-normal tracking-[0.02em] text-accent'
            wordEl.appendChild(accentSpan)
            if (match[3]) wordEl.appendChild(document.createTextNode(match[3]))
            keyWordEl = accentSpan
          } else {
            wordEl.classList.add('font-display', 'font-normal', 'tracking-[0.02em]', 'text-accent')
            keyWordEl = wordEl
          }
        }
      })

      gsap.set(words, { opacity: DIM_OPACITY })
      if (authorEl) {
        gsap.set(authorEl, { opacity: 0.2, y: 14 })
      }
      if (numeralEl) {
        gsap.set(numeralEl, { yPercent: 18 })
      }

      const tl = gsap.timeline({
        defaults: { ease: MOTION_EASE.scrub },
        scrollTrigger: {
          trigger: block,
          start: 'top 38%',
          end: 'bottom 98%',
          scrub: 0.25,
          invalidateOnRefresh: true,
          onToggle: (self) => {
            if (stageContent) {
              stageContent.style.willChange = self.isActive ? 'transform' : ''
            }
          },
        },
      })

      const step = 0.72 / Math.max(1, words.length)
      const wordFadeDur = Math.min(0.18, Math.max(0.08, step * 1.45))

      words.forEach((wordEl, idx) => {
        const at = idx * step
        tl.to(wordEl, { opacity: 1, duration: wordFadeDur }, at)
        if (idx === keyWordIndex && keyWordEl) {
          tl.to(
            keyWordEl,
            { scale: 1.09, duration: wordFadeDur * 0.55, ease: 'power2.out' },
            at,
          )
          tl.to(
            keyWordEl,
            { scale: 1, duration: wordFadeDur * 0.8, ease: 'power2.inOut' },
            at + wordFadeDur * 0.55,
          )
        }
      })

      if (numeralEl) {
        tl.to(numeralEl, { yPercent: -18, duration: 1 }, 0)
      }

      if (authorEl) {
        tl.to(authorEl, { opacity: 1, y: 0, duration: 0.2, ease: 'power2.out' }, 0.76)
      }

      return () => {
        if (stageContent) {
          stageContent.style.willChange = ''
        }
        split.revert()
      }
    },
    { scope: blockRef, dependencies: [quote.text, keyWord, reducedMotion], revertOnUpdate: true },
  )

  if (reducedMotion) {
    return (
      <article
        data-testid="quote-entry"
        data-quote-index={index}
        className="relative border-b border-ink/10 py-14 last:border-b-0 md:py-20"
      >
        <div className="relative pl-6 sm:pl-10">
          <span
            aria-hidden="true"
            className="pointer-events-none block font-display text-sm tracking-[0.2em] text-accent/80"
          >
            {displayIndex}
          </span>
          <blockquote
            data-testid="quote-text"
            className={`mt-4 max-w-[18ch] font-sans font-medium text-ink sm:max-w-[20ch] ${displaySizeClass}`}
          >
            {renderStaticHighlightedQuote(quote.text, keyWord)}
          </blockquote>
          <figcaption className="mt-6 flex items-center gap-3 font-display text-xs uppercase tracking-[0.16em] text-muted">
            <span aria-hidden="true" className="text-accent">
              —
            </span>
            <span>{quote.attribution}</span>
          </figcaption>
        </div>
      </article>
    )
  }

  return (
    <article
      ref={blockRef}
      data-testid="quote-entry"
      data-quote-index={index}
      className="relative h-[145svh] border-b border-ink/10 last:border-b-0"
    >
      <div className="sticky top-0 flex h-[100svh] items-center">
        <div
          ref={stageContentRef}
          className="relative w-full pl-7 pr-2 sm:pl-12 md:pl-16 md:pr-6"
        >
          <span
            ref={numeralRef}
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-[44%] -z-0 -translate-y-1/2 select-none font-display text-[clamp(6rem,24vw,21rem)] font-normal leading-none tracking-[-0.04em] text-ink/[0.045] md:right-4 md:top-1/2"
          >
            {displayIndex}
          </span>

          <div className="relative z-10 max-w-4xl">
            <blockquote
              ref={quoteTextRef}
              data-testid="quote-text"
              className={`max-w-[16ch] font-sans font-medium text-ink sm:max-w-[18ch] md:max-w-[20ch] ${displaySizeClass}`}
            >
              {quote.text}
            </blockquote>

            <figcaption
              ref={authorRef}
              className="mt-7 flex items-center gap-3 font-display text-[11px] uppercase tracking-[0.18em] text-muted/90 sm:mt-9 sm:text-xs"
            >
              <span aria-hidden="true" className="text-accent">
                —
              </span>
              <span>{quote.attribution}</span>
            </figcaption>
          </div>
        </div>
      </div>
    </article>
  )
}

export function QuotesView() {
  const sectionRef = useRef<HTMLElement>(null)
  const railTrackRef = useRef<HTMLDivElement>(null)
  const railFillRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()

  // Single section-level ScrollTrigger for the left dotted progress rail
  useGSAP(
    () => {
      const track = railTrackRef.current
      const fill = railFillRef.current
      if (!track || !fill || reducedMotion) return

      gsap.set(fill, { scaleY: 0 })
      gsap.to(fill, {
        scaleY: 1,
        ease: MOTION_EASE.scrub,
        scrollTrigger: {
          trigger: track,
          start: 'top 60%',
          end: 'bottom 70%',
          scrub: 0.2,
          invalidateOnRefresh: true,
        },
      })
    },
    { scope: sectionRef, dependencies: [reducedMotion], revertOnUpdate: true },
  )

  // Debounced ScrollTrigger refresh on resize without rebuilding quote triggers
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return
    let timer = 0
    const onResize = () => {
      if (timer !== 0) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = 0
        ScrollTrigger.refresh()
      }, 180)
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      if (timer !== 0) window.clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [reducedMotion])

  return (
    <section
      ref={sectionRef}
      id="quotes"
      data-testid="quotes-section"
      className="scroll-mt-14 overflow-x-clip border-t border-line bg-base py-16 md:py-24"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-6 border-b border-ink/10 px-6 pb-8 md:px-12">
        <div>
          <KineticSectionHeading text="quotes" />
          <p className="mt-3 max-w-xl font-sans text-sm text-muted sm:text-[1rem]">
            Collected lines.
          </p>
        </div>
      </div>

      <div ref={railTrackRef} className="relative mx-auto w-full max-w-6xl px-6 md:px-12">
        {!reducedMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-6 w-[2px] md:left-12"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, rgba(244,244,240,0.16) 0 2px, transparent 2px 10px)',
            }}
          >
            <div
              ref={railFillRef}
              data-testid="quotes-progress-rail"
              className="h-full w-full origin-top"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(to bottom, #d71921 0 2px, transparent 2px 10px)',
              }}
            />
          </div>
        )}

        <div>
          {QUOTES.map((quote, index) => (
            <QuoteReadingBlock
              key={quote.id}
              quote={quote}
              index={index}
              reducedMotion={reducedMotion}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
