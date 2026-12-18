import { useGSAP } from '@gsap/react'
import { useEffect, useRef, useState } from 'react'
import { CONTACT_EMAIL, socialLinks } from '../data/social'
import { gsap, SplitText } from '../lib/gsap'
import { formatViewsLabel } from '../utils/viewsCounter'
import { useCursorInteractionsEnabled } from '../utils/useCursorInteractions'

export function FooterLinks() {
  const footerRef = useRef<HTMLElement>(null)
  const discordStatusRef = useRef<HTMLSpanElement>(null)
  const copyTimeoutRef = useRef<number | null>(null)

  const [copyStatus, setCopyStatus] = useState<'Copied' | 'Copy unavailable' | null>(
    null,
  )
  const emailCopyTimeoutRef = useRef<number | null>(null)
  const [emailCopyStatus, setEmailCopyStatus] = useState<
    'Copied' | 'Copy unavailable' | null
  >(null)
  const [viewsCount, setViewsCount] = useState<number | null>(null)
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
    if (typeof window === 'undefined') return
    const footer = footerRef.current
    let mounted = true
    let loaded = false
    let observer: IntersectionObserver | null = null
    let fallbackTimerId: number | null = null

    const loadViews = () => {
      if (loaded) return
      loaded = true
      observer?.disconnect()
      observer = null
      void import('../lib/firebase')
        .then(({ getOrRecordSiteViews }) => getOrRecordSiteViews())
        .then((count) => {
          if (mounted && count !== null) {
            setViewsCount(count)
          }
        })
        .catch(() => {
          // Keep footer resilient if Firestore is unavailable offline
        })
    }

    if (footer && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) {
            loadViews()
          }
        },
        { rootMargin: '500px 0px', threshold: 0 },
      )
      observer.observe(footer)
    } else {
      fallbackTimerId = window.setTimeout(loadViews, 1500)
    }

    return () => {
      mounted = false
      observer?.disconnect()
      if (fallbackTimerId !== null) {
        window.clearTimeout(fallbackTimerId)
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current)
      }
      if (emailCopyTimeoutRef.current !== null) {
        window.clearTimeout(emailCopyTimeoutRef.current)
      }
    }
  }, [])

  useGSAP(
    () => {
      const footer = footerRef.current
      if (!footer || reducedMotion) return

      let cancelled = false
      const splits: SplitText[] = []
      const cleanups: (() => void)[] = []
      const sweepTimers: number[] = []
      const itemSweepTls: (gsap.core.Timeline | null)[] = []
      let observer: IntersectionObserver | null = null

      void document.fonts.ready.then(() => {
        if (cancelled) return

        const items = Array.from(footer.querySelectorAll<HTMLElement>('[data-split]'))
        const itemEntries = items.map((el) => {
          const restColor = getComputedStyle(el).color
          const split = new SplitText(el, { type: 'chars' })
          splits.push(split)
          return { el, restColor, chars: split.chars as HTMLElement[] }
        })

        const hoveredByUser = itemEntries.map(() => false)

        const cancelItemSweep = (index: number) => {
          const timerId = sweepTimers[index]
          if (timerId !== undefined) {
            window.clearTimeout(timerId)
          }
          itemSweepTls[index]?.kill()
          itemSweepTls[index] = null
        }

        if (cursorEnabled) {
          itemEntries.forEach(({ el, restColor, chars }, index) => {
            const onEnter = () => {
              hoveredByUser[index] = true
              cancelItemSweep(index)
              gsap.to(chars, {
                color: '#d71921',
                y: -3,
                duration: 0.24,
                stagger: 0.02,
                ease: 'power2.out',
                overwrite: true,
              })
              gsap.to(el, {
                textDecorationColor: '#d71921',
                duration: 0.24,
                ease: 'power2.out',
                overwrite: 'auto',
              })
            }

            const onLeave = () => {
              cancelItemSweep(index)
              gsap.to(chars, {
                color: restColor,
                y: 0,
                duration: 0.24,
                stagger: 0.02,
                ease: 'power2.out',
                overwrite: true,
              })
              gsap.to(el, {
                textDecorationColor: 'transparent',
                duration: 0.24,
                ease: 'power2.out',
                overwrite: 'auto',
              })
            }

            el.addEventListener('pointerenter', onEnter)
            el.addEventListener('pointerleave', onLeave)
            cleanups.push(() => {
              el.removeEventListener('pointerenter', onEnter)
              el.removeEventListener('pointerleave', onLeave)
            })
          })
        }

        observer = new IntersectionObserver(
          (entries) => {
            if (!entries[0]?.isIntersecting) return
            observer?.disconnect()
            observer = null

            itemEntries.forEach(({ el, restColor, chars }, index) => {
              const delayMs = 120 + index * 240
              const timerId = window.setTimeout(() => {
                if (cancelled || hoveredByUser[index]) return
                const tl = gsap.timeline()
                itemSweepTls[index] = tl

                tl.to(chars, {
                  color: '#d71921',
                  y: -5,
                  duration: 0.24,
                  stagger: 0.02,
                  ease: 'power2.out',
                })
                  .to(
                    el,
                    {
                      textDecorationColor: '#d71921',
                      duration: 0.24,
                      ease: 'power2.out',
                    },
                    '<',
                  )
                  .to(
                    chars,
                    {
                      color: restColor,
                      y: 0,
                      duration: 0.26,
                      stagger: 0.02,
                      ease: 'power2.out',
                    },
                    '>-0.06',
                  )
                  .to(
                    el,
                    {
                      textDecorationColor: 'transparent',
                      duration: 0.26,
                      ease: 'power2.out',
                    },
                    '<',
                  )
              }, delayMs)

              sweepTimers[index] = timerId
            })
          },
          { threshold: 0.25 },
        )

        observer.observe(footer)
      })

      return () => {
        cancelled = true
        sweepTimers.forEach((id) => window.clearTimeout(id))
        itemSweepTls.forEach((tl) => tl?.kill())
        observer?.disconnect()
        cleanups.forEach((fn) => fn())
        splits.forEach((split) => split.revert())
      }
    },
    { scope: footerRef, dependencies: [reducedMotion, cursorEnabled] },
  )

  useGSAP(
    () => {
      const statusEl = discordStatusRef.current
      if (!statusEl || !copyStatus) return

      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current)
      }

      if (reducedMotion) {
        gsap.set(statusEl, { opacity: 1, y: 0 })
        copyTimeoutRef.current = window.setTimeout(() => {
          setCopyStatus(null)
        }, 1250)
        return
      }

      gsap.fromTo(
        statusEl,
        { opacity: 0, y: 3, color: '#f4f4f0' },
        { opacity: 1, y: -3, color: '#d71921', duration: 0.24, ease: 'power2.out', overwrite: true },
      )

      copyTimeoutRef.current = window.setTimeout(() => {
        gsap.to(statusEl, {
          opacity: 0,
          y: -6,
          duration: 0.25,
          ease: 'power2.in',
          onComplete: () => setCopyStatus(null),
        })
      }, 1250)
    },
    { scope: footerRef, dependencies: [copyStatus, reducedMotion] },
  )

  const handleCopyDiscord = async (text: string) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable')
      }
      await navigator.clipboard.writeText(text)
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Copy unavailable')
    }
  }

  const handleCopyEmail = async () => {
    if (emailCopyTimeoutRef.current !== null) {
      window.clearTimeout(emailCopyTimeoutRef.current)
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable')
      }
      await navigator.clipboard.writeText(CONTACT_EMAIL)
      setEmailCopyStatus('Copied')
    } catch {
      setEmailCopyStatus('Copy unavailable')
    }
    emailCopyTimeoutRef.current = window.setTimeout(() => {
      setEmailCopyStatus(null)
    }, 1500)
  }

  return (
    <footer
      id="contact"
      ref={footerRef}
      data-cursor-enabled={cursorEnabled ? 'true' : 'false'}
      className="border-t border-line bg-base"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between md:px-12 md:py-16">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-3 md:flex md:flex-row md:flex-wrap md:gap-8">
          {socialLinks
            .filter((item) => item.showInFooter !== false)
            .map((item) => {
            if (item.href) {
              return (
                <li
                  key={item.label}
                  className="border-b border-line pb-2 md:border-b-0 md:pb-0"
                >
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-split
                    className="inline-block font-display text-2xl tracking-[0.015em] text-ink underline decoration-transparent underline-offset-4"
                  >
                    {item.label}
                  </a>
                </li>
              )
            }

            if (item.copyText) {
              return (
                <li
                  key={item.label}
                  className="relative border-b border-line pb-2 md:border-b-0 md:pb-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyDiscord(item.copyText!)
                    }}
                    data-split
                    className="inline-block cursor-pointer font-display text-2xl tracking-[0.015em] text-ink underline decoration-transparent underline-offset-4"
                  >
                    {item.label}
                  </button>

                  <span
                    ref={discordStatusRef}
                    aria-live="polite"
                    aria-atomic="true"
                    className={`pointer-events-none absolute left-0 top-full mt-1 whitespace-nowrap font-display text-sm ${
                      copyStatus === 'Copy unavailable' ? 'text-accent' : 'text-muted'
                    }`}
                  >
                    {copyStatus ?? ''}
                  </span>
                </li>
              )
            }

            return (
              <li
                key={item.label}
                className="border-b border-line pb-2 md:border-b-0 md:pb-0"
              >
                <span
                  aria-disabled="true"
                  className="inline-block cursor-not-allowed font-display text-2xl tracking-[0.015em] text-muted underline decoration-transparent underline-offset-4"
                >
                  {item.label}
                </span>
              </li>
            )
          })}
          <li className="border-b border-line pb-2 md:border-b-0 md:pb-0">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              data-split
              className="inline-block font-display text-2xl tracking-[0.015em] text-ink underline decoration-transparent underline-offset-4"
            >
              Email
            </a>
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:justify-end">
          <button
            type="button"
            data-testid="footer-copy-email"
            onClick={() => {
              void handleCopyEmail()
            }}
            aria-label={`${CONTACT_EMAIL} — copy contact email`}
            className="cursor-pointer font-sans text-xs tracking-wide text-muted transition-colors duration-150 hover:text-ink"
          >
            {CONTACT_EMAIL}
          </button>
          {emailCopyStatus && (
            <span
              role="status"
              aria-live="polite"
              className="font-display text-xs text-accent"
            >
              {emailCopyStatus}
            </span>
          )}
          {viewsCount !== null && (
            <>
              <span aria-hidden="true" className="text-xs text-ink/25">
                ·
              </span>
              <p
                data-testid="footer-views-counter"
                className="font-sans text-xs tabular-nums tracking-wide text-muted"
              >
                {formatViewsLabel(viewsCount)}
              </p>
            </>
          )}
        </div>
      </div>
    </footer>
  )
}
