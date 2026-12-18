import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap, ScrollTrigger, SplitText } from './gsap'
import { getLenis } from './lenis'
import { detectTouchOrCoarseDevice } from '../utils/scrollHeader'
import {
  clampScrollVelocity,
  computeVelocityScaleX,
  computeVelocitySkewDeg,
  computeVelocityTrackingEm,
  dampScrollVelocity,
  MARQUEE_MOTION,
  MASKED_CHAR_TRAVEL,
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_STAGGER,
  PHOTO_GALLERY_MOTION,
  SCENE_VELOCITY_CONFIG,
  SCROLL_VELOCITY_CONFIG,
  SPLIT_MASK_DESCENDER_PADDING,
} from '../utils/motionMath'

export {
  clampScrollVelocity,
  computeVelocityScaleX,
  computeVelocitySkewDeg,
  computeVelocityTrackingEm,
  dampScrollVelocity,
  MARQUEE_MOTION,
  MASKED_CHAR_TRAVEL,
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_STAGGER,
  PHOTO_GALLERY_MOTION,
  SCENE_VELOCITY_CONFIG,
  SCROLL_VELOCITY_CONFIG,
  SPLIT_MASK_DESCENDER_PADDING,
}

export type SplitMaskMode = 'lines' | 'words' | 'chars' | false

export interface SplitHelperOptions {
  mask?: SplitMaskMode
  aria?: 'auto' | 'hidden' | 'none'
  linesClass?: string
  wordsClass?: string
  charsClass?: string
  deepSlice?: boolean
  autoSplit?: boolean
  revertOnResize?: boolean
  onSplit?: (instance: SplitText) => void
}

export interface SplitHelperResult {
  split: SplitText
  lines: HTMLElement[]
  words: HTMLElement[]
  chars: HTMLElement[]
  masks: HTMLElement[]
  revert: () => void
}

function resolveAriaLabel(el: Element): string {
  const explicit = el.getAttribute('aria-label')
  if (explicit && explicit.trim().length > 0) return explicit
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function ensureAccessibleTextLabel(targets: Element[]): () => void {
  const cleanups: Array<() => void> = []
  for (const el of targets) {
    const label = resolveAriaLabel(el)
    if (!label) continue
    const hadAriaLabel = el.hasAttribute('aria-label')
    const prevAriaLabel = el.getAttribute('aria-label')
    el.setAttribute('aria-label', label)
    cleanups.push(() => {
      if (hadAriaLabel && prevAriaLabel !== null) {
        el.setAttribute('aria-label', prevAriaLabel)
      } else {
        el.removeAttribute('aria-label')
      }
    })
  }
  return () => {
    for (const restore of cleanups) restore()
  }
}

function applyDescenderMaskPadding(masks: Element[]) {
  for (const mask of masks) {
    const el = mask as HTMLElement
    el.style.paddingTop = SPLIT_MASK_DESCENDER_PADDING.top
    el.style.marginTop = SPLIT_MASK_DESCENDER_PADDING.marginTop
    el.style.paddingBottom = SPLIT_MASK_DESCENDER_PADDING.bottom
    el.style.marginBottom = SPLIT_MASK_DESCENDER_PADDING.marginBottom
  }
}

function createSplitHelper(
  target: gsap.DOMTarget,
  type: 'lines' | 'words' | 'chars' | 'lines,words' | 'words,chars' | 'lines,words,chars',
  options: SplitHelperOptions = {},
): SplitHelperResult {
  const elements = gsap.utils.toArray<Element>(target)
  const restoreAria = ensureAccessibleTextLabel(elements)

  const syncSplitElements = (instance: SplitText) => {
    if (options.mask && instance.masks?.length) {
      applyDescenderMaskPadding(instance.masks)
    }
    for (const piece of [...instance.lines, ...instance.words, ...instance.chars]) {
      piece.setAttribute('aria-hidden', 'true')
    }
  }

  const vars: SplitText.Vars = {
    type,
    aria: options.aria ?? 'auto',
    deepSlice: options.deepSlice ?? true,
    autoSplit: options.autoSplit,
    linesClass: options.linesClass,
    wordsClass: options.wordsClass,
    charsClass: options.charsClass,
    onSplit: (instance) => {
      syncSplitElements(instance)
      options.onSplit?.(instance)
    },
  }

  if (options.mask) {
    vars.mask = options.mask
  }

  const split = SplitText.create(target, vars)
  syncSplitElements(split)

  let reverted = false
  let resizeTimer = 0
  let lastWidth = typeof window !== 'undefined' ? window.innerWidth : 0
  const listenForResize = Boolean(options.revertOnResize || options.mask)

  const revert = () => {
    if (reverted) return
    reverted = true
    if (resizeTimer !== 0) {
      window.clearTimeout(resizeTimer)
      resizeTimer = 0
    }
    if (listenForResize && typeof window !== 'undefined') {
      window.removeEventListener('resize', onResize)
    }
    split.revert()
    restoreAria()
  }

  const onResize = () => {
    if (reverted || typeof window === 'undefined') return
    if (Math.abs(window.innerWidth - lastWidth) < 2) return
    lastWidth = window.innerWidth
    if (resizeTimer !== 0) window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      resizeTimer = 0
      if (reverted) return
      if (options.revertOnResize) {
        revert()
      } else if (options.mask && split.masks?.length) {
        applyDescenderMaskPadding(split.masks)
      }
    }, 120)
  }

  if (listenForResize && typeof window !== 'undefined') {
    window.addEventListener('resize', onResize, { passive: true })
  }

  return {
    split,
    lines: split.lines as HTMLElement[],
    words: split.words as HTMLElement[],
    chars: split.chars as HTMLElement[],
    masks: split.masks as HTMLElement[],
    revert,
  }
}

export function splitLines(
  target: gsap.DOMTarget,
  options: SplitHelperOptions = {},
): SplitHelperResult {
  return createSplitHelper(target, 'lines', {
    mask: options.mask ?? 'lines',
    ...options,
  })
}

export function splitWords(
  target: gsap.DOMTarget,
  options: SplitHelperOptions = {},
): SplitHelperResult {
  return createSplitHelper(target, 'words', options)
}

export function splitChars(
  target: gsap.DOMTarget,
  options: SplitHelperOptions = {},
): SplitHelperResult {
  return createSplitHelper(target, 'words,chars', {
    mask: options.mask ?? 'chars',
    ...options,
  })
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  return reduced
}

const sharedScrollVelocityRef: { current: number } = { current: 0 }
let sharedTargetVelocity = 0
let sharedVelocityRefCount = 0
let sharedVelocityRafId = 0
let sharedVelocityLastTime = 0
let sharedVelocityAttachedLenis: ReturnType<typeof getLenis> = null
let sharedVelocityPollTimer = 0
let sharedPrevScrollY = 0
let sharedPrevScrollTime = 0
let sharedVelocityInitialized = false

function stopSharedVelocityLoop() {
  if (sharedVelocityRafId !== 0) {
    window.cancelAnimationFrame(sharedVelocityRafId)
    sharedVelocityRafId = 0
  }
}

function tickSharedVelocity(now: number) {
  if (document.hidden || sharedVelocityRefCount <= 0) {
    sharedVelocityRafId = 0
    return
  }
  const dt = Math.min(0.05, Math.max(0.001, (now - sharedVelocityLastTime) / 1000))
  sharedVelocityLastTime = now

  sharedScrollVelocityRef.current = dampScrollVelocity(
    sharedScrollVelocityRef.current,
    sharedTargetVelocity,
    dt,
    SCROLL_VELOCITY_CONFIG.dampLambda,
  )
  sharedTargetVelocity *= Math.exp(-7 * dt)
  if (Math.abs(sharedTargetVelocity) < SCROLL_VELOCITY_CONFIG.settleEpsilon) {
    sharedTargetVelocity = 0
  }

  if (
    sharedTargetVelocity === 0 &&
    Math.abs(sharedScrollVelocityRef.current) < SCROLL_VELOCITY_CONFIG.settleEpsilon
  ) {
    sharedScrollVelocityRef.current = 0
    sharedVelocityRafId = 0
    return
  }

  sharedVelocityRafId = window.requestAnimationFrame(tickSharedVelocity)
}

function ensureSharedVelocityLoop() {
  if (sharedVelocityRafId !== 0 || document.hidden || sharedVelocityRefCount <= 0) return
  sharedVelocityLastTime = performance.now()
  sharedVelocityRafId = window.requestAnimationFrame(tickSharedVelocity)
}

function onSharedLenisScroll({ velocity }: { velocity: number }) {
  sharedTargetVelocity = clampScrollVelocity(velocity)
  ensureSharedVelocityLoop()
}

function onSharedNativeScroll() {
  if (sharedVelocityAttachedLenis) return
  const now = performance.now()
  const dtMs = Math.max(8, now - sharedPrevScrollTime)
  const raw = ((window.scrollY - sharedPrevScrollY) / dtMs) * 16.67
  sharedPrevScrollY = window.scrollY
  sharedPrevScrollTime = now
  sharedTargetVelocity = clampScrollVelocity(raw)
  ensureSharedVelocityLoop()
}

function onSharedVisibilityChange() {
  if (document.hidden) {
    stopSharedVelocityLoop()
  } else if (sharedTargetVelocity !== 0 || sharedScrollVelocityRef.current !== 0) {
    ensureSharedVelocityLoop()
  }
}

function acquireSharedScrollVelocity() {
  sharedVelocityRefCount += 1
  if (sharedVelocityInitialized || typeof window === 'undefined') return
  sharedVelocityInitialized = true
  sharedPrevScrollY = window.scrollY
  sharedPrevScrollTime = performance.now()
  sharedVelocityAttachedLenis = getLenis()

  if (sharedVelocityAttachedLenis) {
    sharedVelocityAttachedLenis.on('scroll', onSharedLenisScroll)
  } else {
    sharedVelocityPollTimer = window.setInterval(() => {
      const nextLenis = getLenis()
      if (nextLenis && nextLenis !== sharedVelocityAttachedLenis) {
        if (sharedVelocityAttachedLenis) {
          sharedVelocityAttachedLenis.off('scroll', onSharedLenisScroll)
        }
        sharedVelocityAttachedLenis = nextLenis
        sharedVelocityAttachedLenis.on('scroll', onSharedLenisScroll)
        window.clearInterval(sharedVelocityPollTimer)
        sharedVelocityPollTimer = 0
      }
    }, 150)
  }

  window.addEventListener('scroll', onSharedNativeScroll, { passive: true })
  document.addEventListener('visibilitychange', onSharedVisibilityChange)
}

function releaseSharedScrollVelocity() {
  sharedVelocityRefCount = Math.max(0, sharedVelocityRefCount - 1)
  if (sharedVelocityRefCount > 0 || !sharedVelocityInitialized) return
  sharedVelocityInitialized = false
  stopSharedVelocityLoop()
  if (sharedVelocityPollTimer !== 0) {
    window.clearInterval(sharedVelocityPollTimer)
    sharedVelocityPollTimer = 0
  }
  if (sharedVelocityAttachedLenis) {
    sharedVelocityAttachedLenis.off('scroll', onSharedLenisScroll)
    sharedVelocityAttachedLenis = null
  }
  window.removeEventListener('scroll', onSharedNativeScroll)
  document.removeEventListener('visibilitychange', onSharedVisibilityChange)
  sharedTargetVelocity = 0
  sharedScrollVelocityRef.current = 0
}

export function useScrollVelocityRef(): React.MutableRefObject<number> {
  const reducedMotion = useReducedMotion()
  const zeroRef = useRef(0)

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') {
      zeroRef.current = 0
      return
    }
    acquireSharedScrollVelocity()
    return () => {
      releaseSharedScrollVelocity()
    }
  }, [reducedMotion])

  return reducedMotion ? zeroRef : sharedScrollVelocityRef
}

export function useScrollVelocity(): number {
  const reducedMotion = useReducedMotion()
  const [velocity, setVelocity] = useState(0)

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') {
      setVelocity(0)
      return
    }

    let target = 0
    let smoothed = 0
    let rafId = 0
    let lastTime = performance.now()
    let attachedLenis = getLenis()
    let pollTimer = 0

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0
        return
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      smoothed = dampScrollVelocity(smoothed, target, dt, SCROLL_VELOCITY_CONFIG.dampLambda)
      target *= Math.exp(-7 * dt)
      if (Math.abs(target) < SCROLL_VELOCITY_CONFIG.settleEpsilon) target = 0

      if (target === 0 && Math.abs(smoothed) < SCROLL_VELOCITY_CONFIG.settleEpsilon) {
        smoothed = 0
        setVelocity(0)
        rafId = 0
        return
      }

      setVelocity(Math.round(smoothed * 20) / 20)
      rafId = window.requestAnimationFrame(tick)
    }

    const ensureLoop = () => {
      if (rafId !== 0 || document.hidden) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(tick)
    }

    const onLenisScroll = ({ velocity: v }: { velocity: number }) => {
      target = clampScrollVelocity(v)
      ensureLoop()
    }

    let prevScrollY = window.scrollY
    let prevScrollTime = performance.now()
    const onNativeScroll = () => {
      if (attachedLenis) return
      const now = performance.now()
      const dtMs = Math.max(8, now - prevScrollTime)
      const raw = ((window.scrollY - prevScrollY) / dtMs) * 16.67
      prevScrollY = window.scrollY
      prevScrollTime = now
      target = clampScrollVelocity(raw)
      ensureLoop()
    }

    if (attachedLenis) {
      attachedLenis.on('scroll', onLenisScroll)
    } else {
      pollTimer = window.setInterval(() => {
        const nextLenis = getLenis()
        if (nextLenis) {
          attachedLenis = nextLenis
          attachedLenis.on('scroll', onLenisScroll)
          window.clearInterval(pollTimer)
          pollTimer = 0
        }
      }, 150)
    }

    window.addEventListener('scroll', onNativeScroll, { passive: true })

    return () => {
      stopLoop()
      if (pollTimer !== 0) window.clearInterval(pollTimer)
      if (attachedLenis) attachedLenis.off('scroll', onLenisScroll)
      window.removeEventListener('scroll', onNativeScroll)
    }
  }, [reducedMotion])

  return velocity
}

export function useMagneticPull(
  ref: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  maxShiftX = 8,
  maxShiftY = 5,
): void {
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled || typeof window === 'undefined') return

    const xTo = gsap.quickTo(el, 'x', { duration: 0.35, ease: 'power3.out' })
    const yTo = gsap.quickTo(el, 'y', { duration: 0.35, ease: 'power3.out' })

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const halfW = rect.width / 2
      const halfH = rect.height / 2
      const nx = Math.max(-1, Math.min(1, (e.clientX - (rect.left + halfW)) / halfW))
      const ny = Math.max(-1, Math.min(1, (e.clientY - (rect.top + halfH)) / halfH))
      xTo(nx * maxShiftX)
      yTo(ny * maxShiftY)
    }

    const onPointerLeave = () => {
      xTo(0)
      yTo(0)
    }

    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerleave', onPointerLeave)
    el.addEventListener('pointercancel', onPointerLeave)

    return () => {
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerleave', onPointerLeave)
      el.removeEventListener('pointercancel', onPointerLeave)
      gsap.set(el, { clearProps: 'x,y' })
    }
  }, [ref, enabled, maxShiftX, maxShiftY])
}

export interface RevealItem {
  target: gsap.TweenTarget | null | undefined
  from: gsap.TweenVars
  duration?: number
  ease?: string
  stagger?: number
  at?: number | string
}

export interface UseRevealOnScrollOptions {
  triggerRef: React.RefObject<HTMLElement | null>
  getItems: (ctx: { isCoarse: boolean }) => RevealItem[]
  start?: string
  fallbackMs?: number
}

function parseStartViewportRatio(start: string): number {
  const parts = start.trim().split(/\s+/)
  const viewportToken = parts[1] ?? '82%'
  if (viewportToken === 'top') return 0
  if (viewportToken === 'center') return 0.5
  if (viewportToken === 'bottom') return 1
  if (viewportToken.endsWith('%')) {
    const pct = Number.parseFloat(viewportToken.slice(0, -1))
    if (Number.isFinite(pct)) return Math.max(0, Math.min(1, pct / 100))
  }
  return 0.82
}

function resolveRevealTargets(target: gsap.TweenTarget | null | undefined): HTMLElement[] {
  if (!target) return []
  if (Array.isArray(target)) {
    return target.filter((el): el is HTMLElement => el instanceof HTMLElement)
  }
  if (target instanceof HTMLElement) return [target]
  return gsap.utils.toArray<HTMLElement>(target)
}

function buildRevealToVars(
  from: gsap.TweenVars,
  duration: number,
  ease: string,
  stagger?: number,
): gsap.TweenVars {
  const toVars: gsap.TweenVars = {
    duration,
    ease,
    clearProps: 'transform,opacity',
  }
  if (stagger !== undefined) {
    toVars.stagger = stagger
  }
  if ('x' in from) toVars.x = 0
  if ('y' in from) toVars.y = 0
  if ('xPercent' in from) toVars.xPercent = 0
  if ('yPercent' in from) toVars.yPercent = 0
  if ('scale' in from) toVars.scale = 1
  if ('scaleX' in from) toVars.scaleX = 1
  if ('scaleY' in from) toVars.scaleY = 1
  if ('opacity' in from) toVars.opacity = 1
  return toVars
}

export function useRevealOnScroll({
  triggerRef,
  getItems,
  start = 'top 82%',
  fallbackMs = 1500,
}: UseRevealOnScrollOptions): void {
  const reducedMotion = useReducedMotion()
  const hasRevealedRef = useRef(false)
  const getItemsRef = useRef(getItems)

  useLayoutEffect(() => {
    getItemsRef.current = getItems
  })

  useLayoutEffect(() => {
    const trigger = triggerRef.current
    if (!trigger || typeof window === 'undefined') return

    const isCoarse = detectTouchOrCoarseDevice()
    const resolvedItems = getItemsRef
      .current({ isCoarse })
      .map((item) => ({
        ...item,
        elements: resolveRevealTargets(item.target),
      }))
      .filter((item) => item.elements.length > 0)

    const allElements = resolvedItems.flatMap((item) => item.elements)
    if (allElements.length === 0) return

    if (reducedMotion || hasRevealedRef.current) {
      gsap.killTweensOf(allElements)
      gsap.set(allElements, { clearProps: 'transform,opacity' })
      hasRevealedRef.current = true
      return
    }

    const startRatio = parseStartViewportRatio(start)
    const isPastTriggerLine = () => {
      const vh = window.innerHeight || document.documentElement.clientHeight || 0
      if (vh <= 0) return false
      const rect = trigger.getBoundingClientRect()
      return (rect.height > 0 || rect.top < 0) && rect.top <= vh * startRatio
    }

    if (isPastTriggerLine()) {
      gsap.killTweensOf(allElements)
      gsap.set(allElements, { clearProps: 'transform,opacity' })
      hasRevealedRef.current = true
      return
    }

    for (const item of resolvedItems) {
      gsap.set(item.elements, item.from)
    }

    let settled = false
    let fallbackTimer = 0
    let io: IntersectionObserver | null = null
    let st: ScrollTrigger | null = null

    const clearFallback = () => {
      if (fallbackTimer !== 0) {
        window.clearTimeout(fallbackTimer)
        fallbackTimer = 0
      }
    }

    const tl = gsap.timeline({
      paused: true,
      onComplete: () => {
        hasRevealedRef.current = true
        gsap.set(allElements, { clearProps: 'transform,opacity' })
      },
    })

    for (const item of resolvedItems) {
      const toVars = buildRevealToVars(
        item.from,
        item.duration ?? MOTION_DURATION.base,
        item.ease ?? MOTION_EASE.out,
        item.stagger,
      )
      if (item.at !== undefined) {
        tl.to(item.elements, toVars, item.at)
      } else {
        tl.to(item.elements, toVars)
      }
    }

    const revealInstantly = () => {
      if (settled) return
      settled = true
      hasRevealedRef.current = true
      clearFallback()
      io?.disconnect()
      io = null
      st?.kill()
      st = null
      tl.kill()
      gsap.killTweensOf(allElements)
      gsap.set(allElements, { clearProps: 'transform,opacity' })
    }

    const playReveal = () => {
      if (settled) return
      settled = true
      hasRevealedRef.current = true
      clearFallback()
      io?.disconnect()
      io = null
      const rect = trigger.getBoundingClientRect()
      if (rect.bottom < 0) {
        st?.kill()
        st = null
        tl.kill()
        gsap.set(allElements, { clearProps: 'transform,opacity' })
        return
      }
      tl.play(0)
    }

    const armFallbackTimer = () => {
      if (settled || fallbackTimer !== 0) return
      fallbackTimer = window.setTimeout(() => {
        fallbackTimer = 0
        if (settled) return
        const vh = window.innerHeight || document.documentElement.clientHeight || 0
        const rect = trigger.getBoundingClientRect()
        if (
          typeof IntersectionObserver === 'undefined' ||
          vh <= 0 ||
          rect.top <= vh
        ) {
          revealInstantly()
        }
      }, fallbackMs)
    }

    st = ScrollTrigger.create({
      trigger,
      start,
      once: true,
      onEnter: () => {
        playReveal()
      },
      onLeave: () => {
        revealInstantly()
      },
      onRefresh: (self) => {
        if (settled) return
        if (self.progress > 0 || isPastTriggerLine()) {
          revealInstantly()
        }
      },
    })

    if (st.progress > 0 || isPastTriggerLine()) {
      revealInstantly()
      return
    }

    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          if (settled) return
          if (entries.some((entry) => entry.isIntersecting)) {
            armFallbackTimer()
            ScrollTrigger.update()
          }
        },
        { threshold: 0 },
      )
      io.observe(trigger)
    }

    armFallbackTimer()

    return () => {
      clearFallback()
      io?.disconnect()
      st?.kill()
      tl.kill()
      gsap.killTweensOf(allElements)
      gsap.set(allElements, { clearProps: 'transform,opacity' })
    }
  }, [triggerRef, start, fallbackMs, reducedMotion])
}
