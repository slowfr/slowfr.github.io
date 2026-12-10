import { useCallback, useEffect, useRef, useState } from 'react'
import { socialLinks, type SocialLink } from '../data/social'
import { computeDockLayoutFrame, DOCK_CONFIG } from '../lib/dockMath'
import { SocialDockIcon } from './SocialDockIcons'

const REST_CONTAINER_WIDTH =
  socialLinks.length * DOCK_CONFIG.BASE +
  (socialLinks.length - 1) * DOCK_CONFIG.GAP +
  DOCK_CONFIG.PAD * 2

interface SocialGlassDockProps {
  align?: 'center' | 'start'
}

export function SocialGlassDock({ align = 'center' }: SocialGlassDockProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const specRef = useRef<HTMLDivElement>(null)
  const slotRefs = useRef<(HTMLDivElement | null)[]>([])
  const icoRefs = useRef<(HTMLDivElement | null)[]>([])
  const tipRefs = useRef<(HTMLSpanElement | null)[]>([])

  const [copyFeedback, setCopyFeedback] = useState<'Copied' | 'Unavailable' | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const activeFeedbackIndexRef = useRef<number | null>(null)
  const refreshFrameRef = useRef<(() => void) | null>(null)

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
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const triggerBumpRef = useRef<((index: number) => void) | null>(null)

  useEffect(() => {
    const stage = stageRef.current
    const dock = dockRef.current
    const spec = specRef.current
    if (!stage || !dock || !spec) return

    let pointerX = REST_CONTAINER_WIDTH / 2
    let targetPointerX = REST_CONTAINER_WIDTH / 2
    let pointerY = DOCK_CONFIG.HEIGHT / 2
    let targetPointerY = DOCK_CONFIG.HEIGHT / 2
    let hoverBlend = 0
    let targetHoverBlend = 0
    const clickBumps = socialLinks.map(() => 0)
    const startTime = performance.now()
    let lastTime = startTime
    let rafId = 0

    const applyFrame = (entranceTime: number) => {
      const frame = computeDockLayoutFrame({
        count: socialLinks.length,
        pointerX,
        pointerY,
        hoverBlend,
        entranceTime,
        clickBumps,
        reducedMotion,
      })

      dock.style.width = `${frame.dockWidth.toFixed(2)}px`
      dock.style.transform = `translate3d(${frame.dockLeft.toFixed(2)}px, 0, 0)`
      dock.style.opacity = frame.dockOpacity.toFixed(3)

      spec.style.background = `radial-gradient(150px 76px at ${frame.specX.toFixed(1)}px ${DOCK_CONFIG.HEIGHT}px, rgba(215, 25, 33, ${(0.22 * hoverBlend).toFixed(3)}), rgba(244, 244, 240, ${(0.08 * hoverBlend).toFixed(3)}) 48%, rgba(255, 255, 255, 0) 100%)`

      frame.slots.forEach((slot, i) => {
        const slotEl = slotRefs.current[i]
        const icoEl = icoRefs.current[i]
        const tipEl = tipRefs.current[i]
        if (slotEl) {
          slotEl.style.transform = `translate3d(${slot.translateX.toFixed(2)}px, ${slot.translateY.toFixed(2)}px, 0) scale(${slot.scale.toFixed(4)})`
          slotEl.style.opacity = slot.opacity.toFixed(3)
        }
        if (icoEl) {
          icoEl.style.transform = `rotateY(${slot.tiltY.toFixed(2)}deg) rotateX(${slot.tiltX.toFixed(2)}deg)`
        }
        if (tipEl) {
          const forceTip = activeFeedbackIndexRef.current === i
          const effectiveOpacity = forceTip ? 1 : slot.labelOpacity
          const effectiveY = forceTip
            ? Math.min(slot.labelTranslateY, -2)
            : slot.labelTranslateY
          const tipW = tipEl.offsetWidth || 68
          tipEl.style.opacity = effectiveOpacity.toFixed(3)
          tipEl.style.visibility = effectiveOpacity > 0.02 ? 'visible' : 'hidden'
          tipEl.style.transform = `translate3d(${(slot.centerX - tipW / 2).toFixed(1)}px, ${effectiveY.toFixed(1)}px, 0)`
        }
      })
    }

    refreshFrameRef.current = () => {
      applyFrame((performance.now() - startTime) / 1000)
    }

    if (reducedMotion) {
      applyFrame(DOCK_CONFIG.ENTRANCE_DURATION)
      return () => {
        refreshFrameRef.current = null
      }
    }

    const isSettled = (entranceTime: number) =>
      entranceTime >= DOCK_CONFIG.ENTRANCE_DURATION &&
      Math.abs(targetHoverBlend - hoverBlend) < 0.002 &&
      Math.abs(targetPointerX - pointerX) < 0.25 &&
      Math.abs(targetPointerY - pointerY) < 0.25 &&
      clickBumps.every((b) => b < 0.002)

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      const entranceTime = (now - startTime) / 1000

      const ease = 1 - Math.exp(-dt * 16)
      hoverBlend += (targetHoverBlend - hoverBlend) * ease
      pointerX += (targetPointerX - pointerX) * ease
      pointerY += (targetPointerY - pointerY) * ease
      for (let i = 0; i < clickBumps.length; i += 1) {
        if (clickBumps[i] > 0) {
          clickBumps[i] = Math.max(0, clickBumps[i] - dt * 4.5)
        }
      }

      applyFrame(entranceTime)

      if (isSettled(entranceTime)) {
        hoverBlend = targetHoverBlend
        pointerX = targetPointerX
        pointerY = targetPointerY
        applyFrame(DOCK_CONFIG.ENTRANCE_DURATION)
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const ensureRunning = () => {
      if (rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    triggerBumpRef.current = (index: number) => {
      if (index >= 0 && index < clickBumps.length) {
        clickBumps[index] = 1
        ensureRunning()
      }
    }

    let pointerInside = false

    const syncPointer = (event: PointerEvent, isInitialEntry: boolean) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
      const rect = stage.getBoundingClientRect()
      const nextX = event.clientX - rect.left
      const nextY = event.clientY - rect.top
      if (!pointerInside || isInitialEntry) {
        pointerX = nextX
        pointerY = nextY
        pointerInside = true
      }
      targetPointerX = nextX
      targetPointerY = nextY
      targetHoverBlend = 1
      ensureRunning()
    }

    const onPointerEnter = (event: PointerEvent) => {
      syncPointer(event, true)
    }

    const onPointerMove = (event: PointerEvent) => {
      syncPointer(event, false)
    }

    const onPointerLeave = () => {
      pointerInside = false
      targetHoverBlend = 0
      ensureRunning()
    }

    applyFrame(0)
    ensureRunning()

    stage.addEventListener('pointerenter', onPointerEnter)
    stage.addEventListener('pointermove', onPointerMove)
    stage.addEventListener('pointerleave', onPointerLeave)

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      triggerBumpRef.current = null
      refreshFrameRef.current = null
      stage.removeEventListener('pointerenter', onPointerEnter)
      stage.removeEventListener('pointermove', onPointerMove)
      stage.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [reducedMotion])

  useEffect(() => {
    refreshFrameRef.current?.()
  }, [copyFeedback])

  const handleCopyDiscord = useCallback(async (text: string, index: number) => {
    triggerBumpRef.current?.(index)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    activeFeedbackIndexRef.current = index
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(text)
      setCopyFeedback('Copied')
    } catch {
      setCopyFeedback('Unavailable')
    }
    copyTimerRef.current = window.setTimeout(() => {
      activeFeedbackIndexRef.current = null
      setCopyFeedback(null)
    }, 1500)
  }, [])

  return (
    <div
      ref={stageRef}
      data-testid="social-glass-dock"
      aria-label="Social links dock"
      className={`relative block select-none ${align === 'start' ? '-ml-[14px]' : 'mx-auto'}`}
      style={{
        width: `${REST_CONTAINER_WIDTH}px`,
        height: `${DOCK_CONFIG.HEIGHT}px`,
      }}
    >
      {/* Expanded invisible proximity hitbox so approaching the dock magnifies icons early */}
      <div
        data-testid="social-dock-hitbox"
        aria-hidden="true"
        className="pointer-events-auto absolute -inset-x-10 -top-7 -bottom-4 z-0"
      />

      {/* Open Hairline Baseline & Subtle Hover Sheen */}
      <div
        ref={dockRef}
        className="pointer-events-none absolute left-0 top-0 z-0 overflow-hidden [mask-image:radial-gradient(88%_82%_at_50%_62%,black_25%,transparent_100%)]"
        style={{
          height: `${DOCK_CONFIG.HEIGHT}px`,
        }}
      >
        <div
          ref={specRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        />
      </div>

      {/* Interactive Layered Glass Icons */}
      <div
        className="relative z-10 h-full w-full"
        style={{ perspective: '500px' }}
      >
        {socialLinks.map((item: SocialLink, index: number) => {
          const resolvedHref = item.dockHref !== undefined ? item.dockHref : item.href
          const resolvedLabel = item.dockLabel ?? item.label
          const allowsCopyOnDock = item.dockHref === undefined && Boolean(item.copyText)
          const isDisabled = !resolvedHref && !allowsCopyOnDock
          const tipText =
            allowsCopyOnDock && copyFeedback ? copyFeedback : resolvedLabel

          return (
            <div key={item.label} className="contents">
              <div
                ref={(el) => {
                  slotRefs.current[index] = el
                }}
                className="absolute left-0"
                style={{
                  top: `${(DOCK_CONFIG.HEIGHT - DOCK_CONFIG.BASE) / 2}px`,
                  width: `${DOCK_CONFIG.BASE}px`,
                  height: `${DOCK_CONFIG.BASE}px`,
                  transformOrigin: '50% 100%',
                  perspective: '500px',
                }}
              >
                <div
                  ref={(el) => {
                    icoRefs.current[index] = el
                  }}
                  className="h-full w-full"
                  style={{ perspective: '400px' }}
                >
                  {resolvedHref ? (
                    <a
                      href={resolvedHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={resolvedLabel}
                      onClick={() => triggerBumpRef.current?.(index)}
                      className="group/dock block h-full w-full cursor-pointer rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <SocialDockIcon label={item.label} disabled={false} />
                    </a>
                  ) : allowsCopyOnDock && item.copyText ? (
                    <button
                      type="button"
                      aria-label={`Copy ${resolvedLabel} handle (${item.copyText})`}
                      onClick={() => {
                        void handleCopyDiscord(item.copyText!, index)
                      }}
                      className="group/dock block h-full w-full cursor-pointer rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <SocialDockIcon label={item.label} disabled={false} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      aria-label={`${resolvedLabel} (link unavailable)`}
                      className="group/dock block h-full w-full cursor-not-allowed rounded-[6px]"
                    >
                      <SocialDockIcon label={item.label} disabled={isDisabled} />
                    </button>
                  )}
                </div>
              </div>

              <span
                ref={(el) => {
                  tipRefs.current[index] = el
                }}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 -top-8 z-20 flex h-6 items-center whitespace-nowrap rounded-[3px] border border-ink/15 bg-obsidian/95 px-2.5 font-sans text-[11px] font-medium text-ink"
              >
                {tipText}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
