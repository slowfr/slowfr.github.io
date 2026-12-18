import { useGSAP } from '@gsap/react'
import { useEffect, useRef, useState } from 'react'
import { socialLinks } from '../data/social'
import { gsap, SplitText } from '../lib/gsap'
import { useMagneticPull, useScrollVelocityRef } from '../lib/motion'
import {
  computeDotSpacing,
  computeLiftRadius,
  computeMaxCornerDistance,
  computeRippleImpulse,
  HERO_CANVAS_CONFIG,
  projectPoint,
  type HeroRipple,
} from '../utils/canvasMath'
import { isTouchOrCoarsePointer } from '../utils/scrollHeader'
import { useCursorInteractionsEnabled } from '../utils/useCursorInteractions'
import {
  clearTelemetryParticlePool,
  createTelemetryParticlePool,
  DEFAULT_TELEMETRY_PALETTE,
  measureHeroCopyTargetsInRoot,
  measureTelemetryClustersInRoot,
  MONOCHROME_PARTICLE_SHADES,
  readHeroParticlePalette,
  spawnEyeSplitBurst,
  stepTelemetryParticlePool,
  TELEMETRY_FIELD_CONFIG,
  type AsciiEyeSplitPayload,
  type HeroCopyTarget,
  type TelemetryClusterBox,
  type TelemetryParticlePalette,
} from '../utils/telemetryField'
import { ASCII_EYE_RAMP } from '../utils/asciiEyeShader'
import { ConstantaWeather } from './ConstantaWeather'
import { LanyardPresence } from './LanyardPresence'
import { SocialGlassDock } from './SocialGlassDock'

interface CharacterMover {
  el: HTMLElement
  cx: number
  cy: number
  cw: number
  ch: number
  yTo: gsap.QuickToFunc
  wghtTo: gsap.QuickToFunc
}

export type IntroPhase = 'loading' | 'morphing' | 'done'

interface DotSurfaceHeroProps {
  introPhase?: IntroPhase
  eyeSplit?: AsciiEyeSplitPayload | null
}

const ASCII_CHAR_CACHE: readonly string[] = Array.from(
  { length: 128 },
  (_, code) => (code >= 32 && code < 127 ? String.fromCharCode(code) : '.'),
)

export function DotSurfaceHero({
  introPhase = 'done',
  eyeSplit = null,
}: DotSurfaceHeroProps) {
  const rootRef = useRef<HTMLElement>(null)
  const bgWrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fieldCanvasRef = useRef<HTMLCanvasElement>(null)
  const titleWrapRef = useRef<HTMLDivElement>(null)
  const nameZeroRef = useRef<HTMLSpanElement>(null)
  const nameOneRef = useRef<HTMLSpanElement>(null)
  const ruleRef = useRef<HTMLDivElement>(null)
  const copyRef = useRef<HTMLDivElement>(null)
  const ctaRef = useRef<HTMLDivElement>(null)
  const photosBtnRef = useRef<HTMLAnchorElement>(null)
  const spotifyBtnRef = useRef<HTMLAnchorElement>(null)
  const dockWrapRef = useRef<HTMLDivElement>(null)
  const weatherWrapRef = useRef<HTMLDivElement>(null)

  const activeNameRef = useRef<0 | 1>(0)
  const introPhaseRef = useRef<IntroPhase>(introPhase)
  const eyeSplitRef = useRef<AsciiEyeSplitPayload | null>(eyeSplit)
  const cameFromIntroRef = useRef<boolean>(introPhase === 'loading')
  const shouldRevealHero = introPhase !== 'loading'
  const hasTriggeredBurstRef = useRef<boolean>(false)
  const triggerHeroBurstRef = useRef<(() => void) | null>(null)
  const syncClustersRef = useRef<(() => void) | null>(null)
  const copyRevealedRef = useRef<boolean>(false)
  const triggerCopyRevealRef = useRef<(() => void) | null>(null)
  const velocityRef = useScrollVelocityRef()

  useEffect(() => {
    introPhaseRef.current = introPhase
  }, [introPhase])

  useEffect(() => {
    eyeSplitRef.current = eyeSplit
  }, [eyeSplit])

  const [activeName, setActiveName] = useState<0 | 1>(0)
  const cursorEnabled = useCursorInteractionsEnabled()
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  const magneticActive = cursorEnabled && !reducedMotion
  useMagneticPull(photosBtnRef, magneticActive, 8, 5)
  useMagneticPull(spotifyBtnRef, magneticActive, 8, 5)
  useMagneticPull(dockWrapRef, magneticActive, 5, 3)

  const moversRef = useRef<[CharacterMover[], CharacterMover[]]>([[], []])

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  // Interactive 3D dot-matrix canvas
  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let rectLeft = 0
    let rectTop = 0
    let rectWidth = 1
    let rectHeight = 1
    let spacing = 32
    let cols = 0
    let rows = 0
    let restXs: Float32Array = new Float32Array(0)
    let restYs: Float32Array = new Float32Array(0)
    let worldXs: Float32Array = new Float32Array(0)
    let worldYs: Float32Array = new Float32Array(0)
    let ambientBands: Uint8Array = new Uint8Array(0)

    let rotX = 0
    let rotY = 0
    let targetRotX = 0
    let targetRotY = 0
    let pointerActive = false
    let pointerBlend = 0
    let pointerX = 0
    let pointerY = 0
    let targetPointerX = 0
    let targetPointerY = 0
    let lastClientX = 0
    let lastClientY = 0
    let hasClientPointer = false

    const ripples: HeroRipple[] = []
    let rafId = 0
    let lastTime = performance.now()
    let isInView = true
    let isTabVisible = !document.hidden

    const ambientBuckets: [number[], number[], number[], number[]] = [[], [], [], []]
    const activeXs: number[] = []
    const activeYs: number[] = []
    const activeRs: number[] = []
    const activeColors: string[] = []

    const syncCanvasRect = () => {
      const rect = canvas.getBoundingClientRect()
      rectLeft = rect.left
      rectTop = rect.top
      rectWidth = Math.max(1, rect.width)
      rectHeight = Math.max(1, rect.height)
    }

    const rebuildGrid = () => {
      syncCanvasRect()
      width = Math.max(1, Math.round(rectWidth))
      height = Math.max(1, Math.round(rectHeight))

      const dpr = Math.min(HERO_CANVAS_CONFIG.MAX_DPR, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      spacing = computeDotSpacing(width, height)
      cols = Math.ceil((width * HERO_CANVAS_CONFIG.OVERSCAN) / spacing)
      rows = Math.ceil((height * HERO_CANVAS_CONFIG.OVERSCAN) / spacing)

      const total = cols * rows
      restXs = new Float32Array(total)
      restYs = new Float32Array(total)
      worldXs = new Float32Array(total)
      worldYs = new Float32Array(total)
      ambientBands = new Uint8Array(total)

      const cx = width / 2
      const cy = height / 2
      const invW = 1 / Math.max(1, width)
      const invH = 1 / Math.max(1, height)
      const invCx = 1 / Math.max(1, cx)
      const invCy = 1 / Math.max(1, cy)
      const baseScale = HERO_CANVAS_CONFIG.FOCAL / HERO_CANVAS_CONFIG.CAM_Z

      let idx = 0
      for (let r = 0; r < rows; r += 1) {
        const wy = (r - (rows - 1) / 2) * spacing
        for (let c = 0; c < cols; c += 1) {
          const wx = (c - (cols - 1) / 2) * spacing
          const rx = cx + wx * baseScale
          const ry = cy + wy * baseScale
          worldXs[idx] = wx
          worldYs[idx] = wy
          restXs[idx] = rx
          restYs[idx] = ry

          const nx = rx * invW
          const ny = ry * invH
          const rightSweep = nx * 0.78 + (1 - Math.min(1, Math.abs(ny - 0.36))) * 0.22
          const edge = Math.hypot((rx - cx) * invCx, (ry - cy) * invCy)

          if (edge > 0.94 && rightSweep < 0.52) {
            ambientBands[idx] = 0
          } else if (rightSweep < 0.54) {
            ambientBands[idx] = 1
          } else if (rightSweep < 0.76) {
            ambientBands[idx] = 2
          } else {
            ambientBands[idx] = 3
          }

          idx += 1
        }
      }
    }

    const drawDotBatch = (dots: number[], fillStyle: string) => {
      if (dots.length === 0) return
      ctx.fillStyle = fillStyle
      ctx.beginPath()
      for (let i = 0; i < dots.length; i += 3) {
        const x = dots[i]
        const y = dots[i + 1]
        const r = dots[i + 2]
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, HERO_CANVAS_CONFIG.TAU)
      }
      ctx.fill()
    }

    const drawFrame = (dt: number) => {
      ctx.clearRect(0, 0, width, height)

      if (dt > 0) {
        const scrollTilt = Math.max(-0.08, Math.min(0.08, velocityRef.current * 0.0028))
        const rotEase = 1 - Math.exp(-dt * HERO_CANVAS_CONFIG.ROT_EASE_RATE)
        rotX += (targetRotX + scrollTilt - rotX) * rotEase
        rotY += (targetRotY - rotY) * rotEase

        const pointerEase = 1 - Math.exp(-dt * 28)
        pointerX += (targetPointerX - pointerX) * pointerEase
        pointerY += (targetPointerY - pointerY) * pointerEase

        const blendTarget = pointerActive ? 1 : 0
        const blendEase = 1 - Math.exp(-dt * (pointerActive ? 22 : 14))
        pointerBlend += (blendTarget - pointerBlend) * blendEase
      } else if (!pointerActive && pointerBlend < 0.01) {
        pointerBlend = 0
      }

      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const ripple = ripples[i]
        ripple.age += dt
        const radius =
          ripple.age * HERO_CANVAS_CONFIG.RIPPLE_SPEED +
          HERO_CANVAS_CONFIG.RIPPLE_START_RADIUS
        if (radius > ripple.maxDist + 90) {
          ripples.splice(i, 1)
        }
      }

      const cosX = Math.cos(rotX)
      const sinX = Math.sin(rotX)
      const cosY = Math.cos(rotY)
      const sinY = Math.sin(rotY)
      const cx = width / 2
      const cy = height / 2
      const liftRadius = computeLiftRadius(width, height)
      const liftRadiusSq = liftRadius * liftRadius
      const invLiftRadius = 1 / liftRadius
      const hasPointerGlow = pointerBlend > 0.005
      const hasRipples = ripples.length > 0

      const restRgb = HERO_CANVAS_CONFIG.REST_RGB
      const inkRgb = HERO_CANVAS_CONFIG.INK_RGB
      const accentRgb = HERO_CANVAS_CONFIG.ACCENT_RGB

      ambientBuckets[0].length = 0
      ambientBuckets[1].length = 0
      ambientBuckets[2].length = 0
      ambientBuckets[3].length = 0
      activeXs.length = 0
      activeYs.length = 0
      activeRs.length = 0
      activeColors.length = 0

      const count = worldXs.length
      for (let i = 0; i < count; i += 1) {
        const rx = restXs[i]
        const ry = restYs[i]

        let lift = 0
        let liftFactor = 0
        if (hasPointerGlow) {
          const dx = rx - pointerX
          const dy = ry - pointerY
          const distSq = dx * dx + dy * dy
          if (distSq < liftRadiusSq) {
            const falloff = 1 - Math.sqrt(distSq) * invLiftRadius
            liftFactor = falloff * falloff * pointerBlend
            lift = HERO_CANVAS_CONFIG.MAX_POINTER_LIFT * liftFactor
          }
        }

        const impulse = hasRipples ? computeRippleImpulse(rx, ry, ripples) : 0
        const z =
          lift +
          Math.min(
            HERO_CANVAS_CONFIG.RIPPLE_HEIGHT,
            impulse * HERO_CANVAS_CONFIG.RIPPLE_HEIGHT,
          )

        const point = projectPoint(
          worldXs[i],
          worldYs[i],
          z,
          cx,
          cy,
          cosX,
          sinX,
          cosY,
          sinY,
        )

        if (
          point.x < -8 ||
          point.x > width + 8 ||
          point.y < -8 ||
          point.y > height + 8
        ) {
          continue
        }

        const dotRadius = Math.max(1, point.scale * 2)
        const rippleMix = Math.min(1, impulse * 0.95)

        if (liftFactor < 0.01 && rippleMix <= 0.01) {
          ambientBuckets[ambientBands[i]].push(point.x, point.y, dotRadius)
          continue
        }

        const liftT = Math.min(1, liftFactor * 0.92)
        let r = restRgb[0] + (inkRgb[0] - restRgb[0]) * liftT
        let g = restRgb[1] + (inkRgb[1] - restRgb[1]) * liftT
        let b = restRgb[2] + (inkRgb[2] - restRgb[2]) * liftT

        const crimsonSkirt = Math.sin(Math.min(1, liftFactor) * Math.PI) * 0.44
        if (crimsonSkirt > 0.02) {
          r += (accentRgb[0] - r) * crimsonSkirt
          g += (accentRgb[1] - g) * crimsonSkirt
          b += (accentRgb[2] - b) * crimsonSkirt
        }

        if (rippleMix > 0.01) {
          r += (accentRgb[0] - r) * rippleMix
          g += (accentRgb[1] - g) * rippleMix
          b += (accentRgb[2] - b) * rippleMix
        }

        activeXs.push(point.x)
        activeYs.push(point.y)
        activeRs.push(dotRadius)
        activeColors.push(`rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`)
      }

      drawDotBatch(ambientBuckets[0], 'rgb(27, 27, 31)')
      drawDotBatch(ambientBuckets[1], `rgb(${restRgb[0]}, ${restRgb[1]}, ${restRgb[2]})`)
      drawDotBatch(ambientBuckets[2], 'rgb(50, 34, 38)')
      drawDotBatch(ambientBuckets[3], 'rgb(62, 32, 37)')

      for (let i = 0; i < activeXs.length; i += 1) {
        ctx.fillStyle = activeColors[i]
        ctx.beginPath()
        ctx.arc(activeXs[i], activeYs[i], activeRs[i], 0, HERO_CANVAS_CONFIG.TAU)
        ctx.fill()
      }
    }

    rebuildGrid()

    if (reducedMotion) {
      drawFrame(0)
      const observer = new ResizeObserver(() => {
        rebuildGrid()
        drawFrame(0)
      })
      observer.observe(canvas)
      return () => observer.disconnect()
    }

    const observer = new ResizeObserver(() => {
      rebuildGrid()
      drawFrame(0)
    })
    observer.observe(canvas)

    const isSettled = () => {
      const targetBlend = pointerActive ? 1 : 0
      return (
        ripples.length === 0 &&
        Math.abs(targetRotX - rotX) < 1e-4 &&
        Math.abs(targetRotY - rotY) < 1e-4 &&
        Math.abs(targetBlend - pointerBlend) < 1e-3 &&
        (!pointerActive ||
          (Math.abs(targetPointerX - pointerX) < 0.1 &&
            Math.abs(targetPointerY - pointerY) < 0.1))
      )
    }

    const loop = (nowTime: number) => {
      if (!isInView || !isTabVisible) {
        rafId = 0
        return
      }
      const rawDt = (nowTime - lastTime) / 1000
      lastTime = nowTime
      const dt = Math.min(HERO_CANVAS_CONFIG.DELTA_CLAMP, Math.max(0, rawDt))
      drawFrame(dt)
      if (isSettled()) {
        rotX = targetRotX
        rotY = targetRotY
        pointerBlend = pointerActive ? 1 : 0
        if (pointerActive) {
          pointerX = targetPointerX
          pointerY = targetPointerY
        }
        drawFrame(0)
        rafId = 0
        return
      }
      rafId = window.requestAnimationFrame(loop)
    }

    const ensureRunning = () => {
      if (!isInView || !isTabVisible || rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(loop)
    }

    const updatePointerFromClient = (clientX: number, clientY: number, snapOnEnter: boolean) => {
      if (!isInView || rectWidth <= 0 || rectHeight <= 0) return
      const localX = clientX - rectLeft
      const localY = clientY - rectTop
      if (snapOnEnter && !pointerActive && pointerBlend < 0.02) {
        pointerX = localX
        pointerY = localY
      }
      pointerActive = true
      targetPointerX = localX
      targetPointerY = localY
      targetRotY = ((localX / rectWidth) * 2 - 1) * 0.12
      targetRotX = -((localY / rectHeight) * 2 - 1) * 0.1
      ensureRunning()
    }

    const onPointerMove = (event: PointerEvent) => {
      hasClientPointer = true
      lastClientX = event.clientX
      lastClientY = event.clientY
      updatePointerFromClient(event.clientX, event.clientY, true)
    }

    const onPointerLeave = () => {
      pointerActive = false
      hasClientPointer = false
      targetRotX = 0
      targetRotY = 0
      ensureRunning()
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!isInView) return
      syncCanvasRect()
      if (rectWidth <= 0 || rectHeight <= 0) return
      const localX = event.clientX - rectLeft
      const localY = event.clientY - rectTop
      const maxDist = computeMaxCornerDistance(localX, localY, rectWidth, rectHeight)
      ripples.push({ x: localX, y: localY, age: 0, maxDist })
      if (ripples.length > HERO_CANVAS_CONFIG.MAX_RIPPLES) {
        ripples.shift()
      }
      ensureRunning()
    }

    const onScroll = () => {
      if (!isInView) return
      syncCanvasRect()
      if (pointerActive && hasClientPointer) {
        updatePointerFromClient(lastClientX, lastClientY, false)
      }
    }

    const io = new IntersectionObserver(
      (entries) => {
        const nextInView = entries[0]?.isIntersecting ?? false
        if (nextInView === isInView) return
        isInView = nextInView
        if (!isInView) {
          if (rafId !== 0) {
            window.cancelAnimationFrame(rafId)
            rafId = 0
          }
        } else {
          syncCanvasRect()
          if (!isSettled()) ensureRunning()
        }
      },
      { threshold: 0.01 },
    )
    io.observe(root)

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden
      if (!isTabVisible) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
      } else if (isInView && !isSettled()) {
        ensureRunning()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    if (cursorEnabled) {
      root.addEventListener('pointermove', onPointerMove)
      root.addEventListener('pointerleave', onPointerLeave)
      root.addEventListener('pointercancel', onPointerLeave)
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('blur', onPointerLeave)
    }
    root.addEventListener('pointerdown', onPointerDown)

    drawFrame(0)

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
      }
      observer.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (cursorEnabled) {
        root.removeEventListener('pointermove', onPointerMove)
        root.removeEventListener('pointerleave', onPointerLeave)
        root.removeEventListener('pointercancel', onPointerLeave)
        window.removeEventListener('scroll', onScroll)
        window.removeEventListener('blur', onPointerLeave)
      }
      root.removeEventListener('pointerdown', onPointerDown)
    }
  }, [reducedMotion, cursorEnabled])

  // ASCII eye split -> monochrome dust/dot halo lock onto live telemetry clusters
  useEffect(() => {
    const root = rootRef.current
    const fieldCanvas = fieldCanvasRef.current
    if (!root || !fieldCanvas) return

    const ctx = fieldCanvas.getContext('2d')
    if (!ctx) return

    const pool = createTelemetryParticlePool()
    let clusters: TelemetryClusterBox[] = []
    let copyTargets: HeroCopyTarget[] = []
    let copyBox: TelemetryClusterBox | null = null
    let palette: TelemetryParticlePalette = { ...DEFAULT_TELEMETRY_PALETTE }

    const setCanvasState = (
      active: boolean,
      paused: boolean,
      count: number,
      lockedCount: number,
      formingCount: number,
    ) => {
      const nextActive = active ? 'true' : 'false'
      const nextPaused = paused ? 'true' : 'false'
      const nextCount = String(count)
      const nextLocked = String(lockedCount)
      const nextForming = String(formingCount)
      if (fieldCanvas.dataset.active !== nextActive) {
        fieldCanvas.dataset.active = nextActive
      }
      if (fieldCanvas.dataset.paused !== nextPaused) {
        fieldCanvas.dataset.paused = nextPaused
      }
      if (fieldCanvas.dataset.count !== nextCount) {
        fieldCanvas.dataset.count = nextCount
      }
      if (fieldCanvas.dataset.locked !== nextLocked) {
        fieldCanvas.dataset.locked = nextLocked
      }
      if (fieldCanvas.dataset.forming !== nextForming) {
        fieldCanvas.dataset.forming = nextForming
      }
    }

    const syncPalette = () => {
      palette = readHeroParticlePalette(root)
      fieldCanvas.dataset.colorInk = palette.ink
      fieldCanvas.dataset.colorMuted = palette.muted
      fieldCanvas.dataset.colorAccent = palette.accent
    }

    if (reducedMotion) {
      triggerHeroBurstRef.current = null
      syncClustersRef.current = null
      clearTelemetryParticlePool(pool)
      ctx.clearRect(0, 0, fieldCanvas.width, fieldCanvas.height)
      syncPalette()
      setCanvasState(false, false, 0, 0, 0)
      return () => {
        setCanvasState(false, false, 0, 0, 0)
      }
    }

    let width = 1
    let height = 1
    let dpr = 1
    let canvasLeft = 0
    let canvasTop = 0
    let rafId = 0
    let syncRafId = 0
    let lastTime = performance.now()
    let isInView = true
    let isTabVisible = !document.hidden

    let tagsFontFamily = "'Doto Variable', monospace"
    let bodyFontFamily = "'Bricolage Grotesque Variable', system-ui, sans-serif"
    let tagsFont = `700 18px ${tagsFontFamily}`
    let bodyFont = `400 16px ${bodyFontFamily}`
    let tagsFontSizePx = 18
    let bodyFontSizePx = 16
    let lastCopyLayoutKey = ''
    let lastCopyTop = 0
    let fontsLoadedFlag =
      typeof document !== 'undefined' && document.fonts?.status === 'loaded'

    const EYE_FONT =
      '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'

    interface GlyphSprite {
      canvas: HTMLCanvasElement
      w: number
      h: number
      halfW: number
      halfH: number
    }

    const glyphSpriteCache = new Map<string, GlyphSprite>()

    const getOrCreateGlyphSprite = (
      fontFamilyTag: 0 | 1 | 2,
      colorStyle: string,
      code: number,
    ): GlyphSprite | null => {
      const ch = code >= 32 && code < 127 ? ASCII_CHAR_CACHE[code] : '.'
      const key = `${fontFamilyTag}|${colorStyle}|${code}`
      const existing = glyphSpriteCache.get(key)
      if (existing) return existing

      const baseSize =
        fontFamilyTag === 1
          ? tagsFontSizePx
          : fontFamilyTag === 2
            ? bodyFontSizePx
            : 11
      const font =
        fontFamilyTag === 1
          ? tagsFont
          : fontFamilyTag === 2
            ? bodyFont
            : EYE_FONT

      const logicalBox = Math.ceil(baseSize * 1.65)
      const spriteScale = Math.max(1.5, dpr)
      const offCanvas = document.createElement('canvas')
      offCanvas.width = Math.max(8, Math.ceil(logicalBox * spriteScale))
      offCanvas.height = Math.max(8, Math.ceil(logicalBox * spriteScale))
      const octx = offCanvas.getContext('2d')
      if (!octx) return null

      octx.setTransform(spriteScale, 0, 0, spriteScale, 0, 0)
      octx.font = font
      octx.fillStyle = colorStyle
      octx.textAlign = 'center'
      octx.textBaseline = 'middle'
      octx.fillText(ch, logicalBox * 0.5, logicalBox * 0.5)

      const sprite: GlyphSprite = {
        canvas: offCanvas,
        w: logicalBox,
        h: logicalBox,
        halfW: logicalBox * 0.5,
        halfH: logicalBox * 0.5,
      }
      glyphSpriteCache.set(key, sprite)
      return sprite
    }

    const warmGlyphSprites = () => {
      // Pre-warm ASCII eye ramp sprites + measured copy character sprites before handoff
      for (let i = 1; i < ASCII_EYE_RAMP.length; i += 1) {
        const code = ASCII_EYE_RAMP.charCodeAt(i)
        getOrCreateGlyphSprite(0, MONOCHROME_PARTICLE_SHADES[5], code)
        getOrCreateGlyphSprite(0, MONOCHROME_PARTICLE_SHADES[7], code)
      }
      for (let i = 0; i < copyTargets.length; i += 1) {
        const target = copyTargets[i]
        const fontTag: 1 | 2 = target.isDisplay ? 1 : 2
        const color =
          target.kind === 2
            ? palette.muted
            : target.kind === 1
              ? palette.accent
              : palette.ink
        getOrCreateGlyphSprite(fontTag, color, target.charCode)
      }
    }

    const syncClusterBoxes = () => {
      const measured = measureTelemetryClustersInRoot(root)
      const weatherWrap = weatherWrapRef.current
      if (weatherWrap) {
        const currentY = Number(gsap.getProperty(weatherWrap, 'y')) || 0
        if (Math.abs(currentY) > 0.25) {
          for (let i = 0; i < measured.length; i += 1) {
            measured[i].top -= currentY
            measured[i].bottom -= currentY
          }
        }
      }
      clusters = measured
    }

    const syncCopyTargetsIfNeeded = (force = false) => {
      const copyRoot = copyRef.current
      if (!copyRoot) return
      const rootRect = root.getBoundingClientRect()
      const copyRect = copyRoot.getBoundingClientRect()
      const copyY = Number(gsap.getProperty(copyRoot, 'y')) || 0
      const currentCopyTop = copyRect.top - rootRect.top - copyY
      const key = `${Math.round(rootRect.width)}x${Math.round(rootRect.height)}|${Math.round(copyRect.width)}x${Math.round(copyRect.height)}|${fontsLoadedFlag ? 1 : 0}`
      if (!force && key === lastCopyLayoutKey && copyTargets.length > 0) {
        const deltaY = currentCopyTop - lastCopyTop
        if (Math.abs(deltaY) > 0.5) {
          lastCopyTop = currentCopyTop
          for (let k = 0; k < copyTargets.length; k += 1) {
            copyTargets[k].y += deltaY
          }
          if (copyBox) {
            copyBox.top += deltaY
            copyBox.bottom += deltaY
          }
          for (let i = 0; i < pool.capacity; i += 1) {
            if (pool.active[i] === 1 && pool.role[i] === 1) {
              pool.targetY[i] += deltaY
            }
          }
        }
        return
      }
      lastCopyLayoutKey = key
      lastCopyTop = currentCopyTop

      const sampledCopy = measureHeroCopyTargetsInRoot(root, copyY)
      copyTargets = sampledCopy.targets
      copyBox = sampledCopy.box
      if (copyBox) {
        lastCopyTop = copyBox.top
      }
      const nextTagsPx = Math.round(sampledCopy.tagsFontSizePx * 10) / 10
      const nextBodyPx = Math.round(sampledCopy.bodyFontSizePx * 10) / 10
      const nextTagsFamily = sampledCopy.tagsFontFamily || tagsFontFamily
      const nextBodyFamily = sampledCopy.bodyFontFamily || bodyFontFamily
      if (
        nextTagsPx !== tagsFontSizePx ||
        nextBodyPx !== bodyFontSizePx ||
        nextTagsFamily !== tagsFontFamily ||
        nextBodyFamily !== bodyFontFamily
      ) {
        tagsFontSizePx = nextTagsPx
        bodyFontSizePx = nextBodyPx
        tagsFontFamily = nextTagsFamily
        bodyFontFamily = nextBodyFamily
        tagsFont = `700 ${tagsFontSizePx}px ${tagsFontFamily}`
        bodyFont = `400 ${bodyFontSizePx}px ${bodyFontFamily}`
        glyphSpriteCache.clear()
      }
      warmGlyphSprites()
    }

    const syncClusters = () => {
      syncClusterBoxes()
      syncCopyTargetsIfNeeded(false)
    }

    const syncMetrics = (forceCopy = false) => {
      const rect = root.getBoundingClientRect()
      canvasLeft = rect.left
      canvasTop = rect.top
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const nextDpr = Math.min(2, window.devicePixelRatio || 1)
      if (nextDpr !== dpr) {
        dpr = nextDpr
        glyphSpriteCache.clear()
      }
      const targetW = Math.round(width * dpr)
      const targetH = Math.round(height * dpr)
      if (fieldCanvas.width !== targetW || fieldCanvas.height !== targetH) {
        fieldCanvas.width = targetW
        fieldCanvas.height = targetH
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      syncPalette()
      syncClusterBoxes()
      syncCopyTargetsIfNeeded(forceCopy)
    }

    const scheduleSyncMetrics = () => {
      if (introPhaseRef.current === 'loading' || syncRafId !== 0) return
      syncRafId = window.requestAnimationFrame(() => {
        syncRafId = 0
        syncMetrics(false)
      })
    }

    syncClustersRef.current = syncClusters

    // Pre-allocated speck batches: shadeCount (8) x alphaLevels (7) -> zero allocations per frame
    const SHADE_COUNT = MONOCHROME_PARTICLE_SHADES.length
    const ALPHA_LEVELS = 7
    const ALPHA_VALUES = [0.06, 0.16, 0.28, 0.42, 0.56, 0.72, 0.88] as const
    const speckBuckets: number[][] = Array.from(
      { length: SHADE_COUNT * ALPHA_LEVELS },
      () => [],
    )
    const TAU = HERO_CANVAS_CONFIG.TAU

    const renderParticles = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      for (let b = 0; b < speckBuckets.length; b += 1) {
        speckBuckets[b].length = 0
      }

      const inkStyle = palette.ink
      const mutedStyle = palette.muted

      const cap = pool.capacity
      const activeArr = pool.active
      const lockedArr = pool.locked
      const roleArr = pool.role
      const kindArr = pool.kind
      const shadeIdxArr = pool.shadeIdx
      const copyIsDisplayArr = pool.copyIsDisplay
      const glyphCodeArr = pool.glyphCode
      const glyphAlphaArr = pool.glyphAlpha
      const glyphScaleArr = pool.glyphScale
      const glyphAngleArr = pool.glyphAngle
      const flightElapsedArr = pool.flightElapsed
      const flightDurArr = pool.flightDur
      const alphaArr = pool.alpha
      const radiusArr = pool.radius
      const xArr = pool.x
      const yArr = pool.y

      // Pass 1: Blit morphing ASCII / target copy glyphs via pre-warmed sprite cache
      for (let i = 0; i < cap; i += 1) {
        if (activeArr[i] === 0) continue

        const a = alphaArr[i]
        if (a > 0.008 && roleArr[i] === 0) {
          const sIdx = shadeIdxArr[i] < SHADE_COUNT ? shadeIdxArr[i] : 5
          const aIdx = Math.min(ALPHA_LEVELS - 1, Math.max(0, Math.floor(a * ALPHA_LEVELS)))
          speckBuckets[sIdx * ALPHA_LEVELS + aIdx].push(xArr[i], yArr[i], radiusArr[i])
        }

        const ga = glyphAlphaArr[i]
        if (ga <= 0.015) continue

        const role = roleArr[i]
        const isLocked = lockedArr[i] === 1
        const isTargetGlyph =
          role === 1 &&
          (isLocked ||
            flightElapsedArr[i] >=
              flightDurArr[i] * TELEMETRY_FIELD_CONFIG.COPY_GLYPH_MORPH_U)
        const fontTag: 0 | 1 | 2 = isTargetGlyph
          ? copyIsDisplayArr[i] === 1
            ? 1
            : 2
          : 0

        const colorStyle =
          role === 1
            ? isTargetGlyph
              ? kindArr[i] === 2
                ? mutedStyle
                : kindArr[i] === 1
                  ? palette.accent
                  : inkStyle
              : MONOCHROME_PARTICLE_SHADES[
                  shadeIdxArr[i] >= 5 ? 7 : 5
                ]
            : MONOCHROME_PARTICLE_SHADES[shadeIdxArr[i] >= 5 ? 7 : 5]

        const sprite = getOrCreateGlyphSprite(fontTag, colorStyle, glyphCodeArr[i])
        if (!sprite) continue

        const x = xArr[i]
        const y = yArr[i]
        const scale = glyphScaleArr[i]
        const angle = glyphAngleArr[i]

        ctx.globalAlpha = ga
        if (Math.abs(scale - 1) < 0.008 && Math.abs(angle) < 0.008) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.drawImage(
            sprite.canvas,
            x - sprite.halfW,
            y - sprite.halfH,
            sprite.w,
            sprite.h,
          )
        } else {
          const cos = Math.cos(angle) * scale * dpr
          const sin = Math.sin(angle) * scale * dpr
          ctx.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr)
          ctx.drawImage(
            sprite.canvas,
            -sprite.halfW,
            -sprite.halfH,
            sprite.w,
            sprite.h,
          )
        }
      }

      // Pass 2: Batched monochrome dots & fine dust specks (zero lines, zero bars)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      for (let s = 0; s < SHADE_COUNT; s += 1) {
        const fill = MONOCHROME_PARTICLE_SHADES[s]
        ctx.fillStyle = fill
        const rowOffset = s * ALPHA_LEVELS
        for (let ab = 0; ab < ALPHA_LEVELS; ab += 1) {
          const bucket = speckBuckets[rowOffset + ab]
          if (bucket.length === 0) continue
          ctx.globalAlpha = ALPHA_VALUES[ab]
          ctx.beginPath()
          for (let k = 0; k < bucket.length; k += 3) {
            const px = bucket[k]
            const py = bucket[k + 1]
            const pr = bucket[k + 2]
            ctx.moveTo(px + pr, py)
            ctx.arc(px, py, pr, 0, TAU)
          }
          ctx.fill()
        }
      }

      ctx.globalAlpha = 1
    }

    const canAnimate = () => isInView && isTabVisible

    const pauseLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      setCanvasState(
        pool.activeCount > 0,
        pool.activeCount > 0,
        pool.activeCount,
        pool.lockedCount,
        pool.formedCount,
      )
    }

    const loop = (nowTime: number) => {
      if (!canAnimate()) {
        pauseLoop()
        return
      }

      const rawDt = (nowTime - lastTime) / 1000
      lastTime = nowTime
      const dt = Math.min(0.05, Math.max(0, rawDt))

      const remaining = stepTelemetryParticlePool(
        pool,
        clusters,
        dt,
        width,
        height,
        copyBox,
      )
      renderParticles()

      if (
        cameFromIntroRef.current &&
        !copyRevealedRef.current &&
        triggerCopyRevealRef.current
      ) {
        let shouldRevealCopy = pool.formedCount === 0
        if (!shouldRevealCopy) {
          const cap = pool.capacity
          for (let i = 0; i < cap; i += 1) {
            if (
              pool.active[i] === 1 &&
              pool.role[i] === 1 &&
              pool.locked[i] === 1 &&
              pool.flightElapsed[i] >= pool.holdDur[i]
            ) {
              shouldRevealCopy = true
              break
            }
          }
        }
        if (shouldRevealCopy) {
          triggerCopyRevealRef.current()
        }
      }

      if (remaining === 0) {
        ctx.clearRect(0, 0, width, height)
        setCanvasState(false, false, 0, 0, 0)
        rafId = 0
        return
      }

      setCanvasState(true, false, remaining, pool.lockedCount, pool.formedCount)
      rafId = window.requestAnimationFrame(loop)
    }

    const ensureRunning = () => {
      if (!canAnimate()) {
        pauseLoop()
        return
      }
      setCanvasState(
        pool.activeCount > 0,
        false,
        pool.activeCount,
        pool.lockedCount,
        pool.formedCount,
      )
      if (rafId !== 0) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(loop)
    }

    triggerHeroBurstRef.current = () => {
      if (typeof document !== 'undefined' && document.fonts?.status === 'loaded') {
        fontsLoadedFlag = true
      }
      syncMetrics(true)

      const coarse = isTouchOrCoarsePointer(
        window.matchMedia('(pointer: coarse)').matches,
        navigator.maxTouchPoints || 0,
      )

      const spawned = spawnEyeSplitBurst(pool, {
        width,
        height,
        canvasViewportLeft: canvasLeft,
        canvasViewportTop: canvasTop,
        clusters,
        copyTargets,
        eyeSplit: eyeSplitRef.current,
        isCoarsePointer: coarse,
      })

      if (spawned > 0) {
        stepTelemetryParticlePool(pool, clusters, 0, width, height, copyBox)
        renderParticles()
        ensureRunning()
        if (pool.formedCount === 0) {
          triggerCopyRevealRef.current?.()
        }
      } else {
        triggerCopyRevealRef.current?.()
      }
    }

    if (introPhaseRef.current !== 'loading') {
      syncMetrics(true)
    }
    setCanvasState(false, false, 0, 0, 0)

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleSyncMetrics)
      resizeObserver.observe(root)
      const copyNode = copyRef.current
      const weatherNode = root.querySelector<HTMLElement>('[data-hero-weather]')
      const lanyardNode = root.querySelector<HTMLElement>('[data-testid="lanyard-presence"]')
      if (copyNode) resizeObserver.observe(copyNode)
      if (weatherNode) resizeObserver.observe(weatherNode)
      if (lanyardNode) resizeObserver.observe(lanyardNode)
    }

    void document.fonts.ready.then(() => {
      fontsLoadedFlag = true
      glyphSpriteCache.clear()
      if (introPhaseRef.current !== 'loading') {
        syncMetrics(true)
      }
    })

    let intersectionObserver: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0]
          if (!entry) return
          const nextInView = entry.isIntersecting
          if (nextInView === isInView) return
          isInView = nextInView
          if (isInView && pool.activeCount > 0) {
            ensureRunning()
          } else if (!isInView) {
            pauseLoop()
          }
        },
        { threshold: 0.01 },
      )
      intersectionObserver.observe(root)
    }

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden
      if (isTabVisible && pool.activeCount > 0) {
        ensureRunning()
      } else if (!isTabVisible) {
        pauseLoop()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('resize', scheduleSyncMetrics)

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
      }
      if (syncRafId !== 0) {
        window.cancelAnimationFrame(syncRafId)
      }
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('resize', scheduleSyncMetrics)
      glyphSpriteCache.clear()
      triggerHeroBurstRef.current = null
      syncClustersRef.current = null
      clearTelemetryParticlePool(pool)
      ctx.clearRect(0, 0, fieldCanvas.width, fieldCanvas.height)
      setCanvasState(false, false, 0, 0, 0)
    }
  }, [reducedMotion])

  useEffect(() => {
    if (reducedMotion || introPhase === 'loading') {
      return
    }
    if (introPhase === 'done') {
      syncClustersRef.current?.()
    }
    if (hasTriggeredBurstRef.current) {
      return
    }
    hasTriggeredBurstRef.current = true
    triggerHeroBurstRef.current?.()
  }, [introPhase, reducedMotion])

  // Entrance timeline (waits for IntroLoader morph when active)
  useGSAP(
    () => {
      const canvas = canvasRef.current
      const titleWrap = titleWrapRef.current
      const rule = ruleRef.current
      const copy = copyRef.current
      const cta = ctaRef.current
      const dockWrap = dockWrapRef.current
      const weatherWrap = weatherWrapRef.current

      if (!shouldRevealHero) {
        gsap.set(
          [canvas, rule, copy, cta, dockWrap, weatherWrap].filter(Boolean),
          { autoAlpha: 0 },
        )
        if (titleWrap) {
          gsap.set(titleWrap, { autoAlpha: 1, y: 0 })
        }
        return
      }

      if (reducedMotion) {
        gsap.set(
          [canvas, titleWrap, rule, copy, cta, dockWrap, weatherWrap].filter(
            Boolean,
          ),
          { clearProps: 'opacity,visibility,transform' },
        )
        return
      }

      const tl = gsap.timeline({
        defaults: { ease: 'power3.out' },
        onComplete: () => {
          syncClustersRef.current?.()
        },
      })
      if (canvas) {
        tl.fromTo(
          canvas,
          { autoAlpha: 0, scaleX: 1.025, scaleY: 1.025 },
          { autoAlpha: 1, scaleX: 1, scaleY: 1, duration: 0.85, clearProps: 'scaleX,scaleY' },
          0,
        )
      }
      if (titleWrap) {
        if (cameFromIntroRef.current) {
          gsap.set(titleWrap, { autoAlpha: 1, y: 0 })
        } else {
          tl.fromTo(
            titleWrap,
            { autoAlpha: 0, y: 18 },
            { autoAlpha: 1, y: 0, duration: 0.72 },
            0.12,
          )
        }
      }
      if (rule) {
        tl.fromTo(
          rule,
          { autoAlpha: 0, scaleX: 0 },
          {
            autoAlpha: 1,
            scaleX: 1,
            duration: 0.65,
            clearProps: 'scaleX',
          },
          0.18,
        )
      }
      if (copy) {
        if (cameFromIntroRef.current) {
          copyRevealedRef.current = false
          gsap.set(copy, { autoAlpha: 0, y: 0 })
          const isCompactMorph =
            typeof window !== 'undefined' &&
            (window.innerWidth < TELEMETRY_FIELD_CONFIG.MOBILE_BREAKPOINT_PX ||
              isTouchOrCoarsePointer(
                window.matchMedia('(pointer: coarse)').matches,
                navigator.maxTouchPoints || 0,
              ))
          const revealCopy = () => {
            if (copyRevealedRef.current) return
            copyRevealedRef.current = true
            gsap.to(copy, {
              autoAlpha: 1,
              y: 0,
              duration: isCompactMorph ? 0.36 : 0.44,
              ease: 'power1.inOut',
              overwrite: true,
              clearProps: 'y',
            })
          }
          triggerCopyRevealRef.current = revealCopy
          tl.call(revealCopy, [], isCompactMorph ? 1.85 : 2.3)
        } else {
          tl.fromTo(
            copy,
            { autoAlpha: 0, y: 12 },
            { autoAlpha: 1, y: 0, duration: 0.56 },
            0.24,
          )
        }
      }
      if (cta) {
        tl.fromTo(
          cta,
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.5,
            clearProps: 'y',
          },
          0.3,
        )
      }
      if (dockWrap) {
        tl.fromTo(
          dockWrap,
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.52,
            clearProps: 'y',
          },
          0.35,
        )
      }
      if (weatherWrap) {
        tl.fromTo(
          weatherWrap,
          { autoAlpha: 0, y: 14 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.68,
            clearProps: 'y',
          },
          0.28,
        )
      }

      return () => {
        triggerCopyRevealRef.current = null
      }
    },
    { scope: rootRef, dependencies: [reducedMotion, shouldRevealHero] },
  )

  // Scroll-triggered compositor parallax, opacity fade, and wordmark drift into ScrollScenes
  useGSAP(
    () => {
      const root = rootRef.current
      const bgWrap = bgWrapRef.current
      const titleWrap = titleWrapRef.current
      const weatherWrap = weatherWrapRef.current
      if (!root || !bgWrap) return

      if (reducedMotion) {
        gsap.set(bgWrap, { clearProps: 'opacity,y' })
        if (titleWrap) gsap.set(titleWrap, { clearProps: 'y,scaleX,opacity' })
        if (weatherWrap) gsap.set(weatherWrap, { clearProps: 'y' })
        return
      }

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      })

      tl.fromTo(
        bgWrap,
        { opacity: 1, y: 0 },
        { opacity: 0.16, y: 24, ease: 'none' },
        0,
      )
      if (titleWrap) {
        tl.fromTo(
          titleWrap,
          { y: 0, scaleX: 1, opacity: 1 },
          { y: -44, scaleX: 1.035, opacity: 0.72, ease: 'none' },
          0,
        )
      }
      if (weatherWrap) {
        tl.fromTo(weatherWrap, { y: 0 }, { y: -22, ease: 'none' }, 0)
      }

      return () => {
        tl.scrollTrigger?.kill()
        tl.kill()
        gsap.set(bgWrap, { clearProps: 'opacity,y' })
        if (titleWrap) gsap.set(titleWrap, { clearProps: 'y,scaleX,opacity' })
        if (weatherWrap) gsap.set(weatherWrap, { clearProps: 'y' })
      }
    },
    { scope: rootRef, dependencies: [reducedMotion], revertOnUpdate: true },
  )

  // Hero SplitText character repulsion
  useGSAP(
    () => {
      const root = rootRef.current
      const span0 = nameZeroRef.current
      const span1 = nameOneRef.current
      if (!root || !span0 || !span1) return

      if (reducedMotion || !cursorEnabled) {
        return
      }

      let cancelled = false
      let split0: SplitText | null = null
      let split1: SplitText | null = null
      let resizeObserver: ResizeObserver | null = null
      let onResize: (() => void) | null = null
      let onScroll: (() => void) | null = null
      let onPointerMove: ((e: PointerEvent) => void) | null = null
      let onPointerLeave: (() => void) | null = null
      let pointerInside = false
      let lastClientX = 0
      let lastClientY = 0

      const resetMovers = () => {
        for (const group of moversRef.current) {
          for (const mover of group) {
            mover.yTo(0)
            mover.wghtTo(300)
          }
        }
      }

      const measure = () => {
        const scrollX = window.scrollX
        const scrollY = window.scrollY
        for (const group of moversRef.current) {
          for (const mover of group) {
            const rect = mover.el.getBoundingClientRect()
            const currentYOffset = Number(gsap.getProperty(mover.el, 'y')) || 0
            mover.cx = rect.left + scrollX + rect.width / 2
            mover.cy = rect.top + scrollY - currentYOffset + rect.height / 2
            mover.cw = Math.max(1, rect.width)
            mover.ch = Math.max(1, rect.height)
          }
        }
      }

      const applyRepulsion = (clientX: number, clientY: number) => {
        if (introPhaseRef.current !== 'done') return
        const pointerDocX = clientX + window.scrollX
        const pointerDocY = clientY + window.scrollY
        const activeGroup = moversRef.current[activeNameRef.current]
        for (const mover of activeGroup) {
          const dx = pointerDocX - mover.cx
          const dy = pointerDocY - mover.cy
          if (Math.abs(dx) > mover.cw * 0.65 || Math.abs(dy) > mover.ch * 0.55) {
            mover.yTo(0)
            mover.wghtTo(300)
            continue
          }
          const strength =
            1 - Math.min(1, Math.hypot(dx, dy) / (mover.cw * 0.9))
          mover.yTo(-24 * strength)
          mover.wghtTo(300 + 600 * strength)
        }
      }

      void document.fonts.ready.then(() => {
        if (cancelled) return

        split0 = new SplitText(span0, { type: 'chars' })
        split1 = new SplitText(span1, { type: 'chars' })

        const makeGroup = (chars: HTMLElement[]): CharacterMover[] =>
          chars.map((el) => {
            el.style.fontVariationSettings = '"wght" var(--wght, 300)'
            gsap.set(el, { '--wght': 300, y: 0 })
            const rect = el.getBoundingClientRect()
            return {
              el,
              cx: rect.left + window.scrollX + rect.width / 2,
              cy: rect.top + window.scrollY + rect.height / 2,
              cw: Math.max(1, rect.width),
              ch: Math.max(1, rect.height),
              yTo: gsap.quickTo(el, 'y', { duration: 0.22, ease: 'power3.out' }),
              wghtTo: gsap.quickTo(el, '--wght', {
                duration: 0.22,
                ease: 'power3.out',
              }),
            }
          })

        moversRef.current = [
          makeGroup(split0.chars as HTMLElement[]),
          makeGroup(split1.chars as HTMLElement[]),
        ]
        measure()

        onResize = () => measure()
        onScroll = () => {
          if (pointerInside) {
            applyRepulsion(lastClientX, lastClientY)
          }
        }
        onPointerMove = (event: PointerEvent) => {
          pointerInside = true
          lastClientX = event.clientX
          lastClientY = event.clientY
          applyRepulsion(event.clientX, event.clientY)
        }
        onPointerLeave = () => {
          pointerInside = false
          resetMovers()
        }

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => measure())
          resizeObserver.observe(root)
        }
        window.addEventListener('resize', onResize)
        window.addEventListener('scroll', onScroll, { passive: true })
        root.addEventListener('pointermove', onPointerMove)
        root.addEventListener('pointerleave', onPointerLeave)
      })

      return () => {
        cancelled = true
        resizeObserver?.disconnect()
        if (onResize) window.removeEventListener('resize', onResize)
        if (onScroll) window.removeEventListener('scroll', onScroll)
        if (onPointerMove) root.removeEventListener('pointermove', onPointerMove)
        if (onPointerLeave) root.removeEventListener('pointerleave', onPointerLeave)
        moversRef.current = [[], []]
        split0?.revert()
        split1?.revert()
      }
    },
    {
      scope: rootRef,
      dependencies: [reducedMotion, cursorEnabled],
      revertOnUpdate: true,
    },
  )

  const handleToggleName = () => {
    const next: 0 | 1 = activeNameRef.current === 0 ? 1 : 0
    activeNameRef.current = next
    setActiveName(next)

    const span0 = nameZeroRef.current
    const span1 = nameOneRef.current
    if (!span0 || !span1) return

    const shown = next === 0 ? span0 : span1
    const hidden = next === 0 ? span1 : span0

    gsap.killTweensOf([span0, span1])
    gsap.set(hidden, { opacity: 0, y: 0 })

    for (const group of moversRef.current) {
      for (const mover of group) {
        mover.yTo(0)
        mover.wghtTo(300)
      }
    }

    if (reducedMotion) {
      gsap.set(shown, { opacity: 1, y: 0 })
      return
    }

    gsap.fromTo(
      shown,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.22, ease: 'power2.out', overwrite: true },
    )
  }

  const spotifyEntry = socialLinks.find((link) => link.label === 'Spotify')
  const spotifyHref = spotifyEntry?.href ?? null

  return (
    <section
      ref={rootRef}
      data-testid="hero-section"
      data-cursor-enabled={cursorEnabled ? 'true' : 'false'}
      className="relative flex min-h-svh w-full select-none items-center overflow-hidden bg-base"
    >
      <div
        ref={bgWrapRef}
        data-testid="hero-bg-layer"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <div className="editorial-crimson-atmosphere pointer-events-none absolute inset-0" />
        <canvas
          ref={canvasRef}
          data-testid="hero-dot-canvas"
          aria-hidden="true"
          className="pointer-events-none relative z-[1] h-full w-full"
        />
        <div className="editorial-vignette pointer-events-none absolute inset-0 z-[2]" />
        <div className="editorial-grain pointer-events-none absolute inset-0 z-[3]" />
      </div>

      <canvas
        ref={fieldCanvasRef}
        data-testid="hero-telemetry-field"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full ${
          introPhase === 'morphing' ? 'z-[55]' : 'z-[5]'
        }`}
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pt-20 pb-10 md:px-12 md:pt-24 md:pb-12">
        <div ref={titleWrapRef} className="min-w-0 origin-left will-change-transform">
          <h1 className="m-0">
            <button
              type="button"
              onClick={handleToggleName}
              aria-label={
                activeName === 0
                  ? 'vix2powered, switch to slowframes'
                  : 'slowframes, switch to vix2powered'
              }
              className="grid cursor-pointer select-none text-left font-display text-[clamp(2.45rem,11.8vw,4.85rem)] leading-[0.84] tracking-[0.01em] text-ink lg:text-[clamp(5.25rem,10.6vw,10.5rem)]"
            >
              <span
                ref={nameZeroRef}
                data-hero-wordmark
                aria-hidden={activeName !== 0}
                className={`col-start-1 row-start-1 whitespace-nowrap drop-shadow-[0_0_40px_rgba(215,25,33,0.18)] ${
                  introPhase !== 'done' ? 'opacity-0' : ''
                }`}
              >
                vix2powered
              </span>
              <span
                ref={nameOneRef}
                aria-hidden={activeName !== 1}
                className="col-start-1 row-start-1 whitespace-nowrap opacity-0 drop-shadow-[0_0_40px_rgba(215,25,33,0.18)]"
              >
                slowframes
              </span>
            </button>
          </h1>
        </div>

        <div
          ref={ruleRef}
          aria-hidden="true"
          className="relative mt-5 mb-6 h-px w-full origin-left bg-gradient-to-r from-ink/25 via-ink/10 to-transparent lg:mt-6 lg:mb-8"
        >
          <span className="absolute left-0 top-0 h-px w-8 bg-accent" />
        </div>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-0">
          <div className="min-w-0 lg:col-span-5">
            <div ref={copyRef} data-hero-copy className="max-w-[30rem]">
              <p
                data-hero-copy-tags
                className="font-display text-[1.0625rem] font-bold leading-relaxed tracking-[0.04em] text-ink sm:text-[1.1875rem]"
                style={{ fontVariationSettings: '"wght" 700' }}
              >
                tech<span data-hero-copy-accent className="text-accent">, </span>gaming
                <span data-hero-copy-accent className="text-accent">, </span>music
                <span data-hero-copy-accent className="text-accent">, </span>photography
              </p>
              <p
                data-hero-copy-body
                className="mt-4 max-w-[43ch] text-pretty font-sans text-[0.975rem] leading-[1.7] text-muted sm:text-[1.03125rem]"
              >
                <span data-hero-copy-ink className="text-ink">I build PCs</span>, always messing around with AI to
                make cool stuff, and barely ever leave the house. Mostly online, playing games,
                or stepping out only when something looks worth taking{' '}
                <span className="whitespace-nowrap">a photo of.</span>
              </p>
            </div>

            <div ref={ctaRef} className="mt-7 flex flex-wrap items-center gap-3">
              <a
                ref={photosBtnRef}
                href="#photos"
                className="inline-flex min-h-11 items-center justify-center rounded-[3px] bg-ink px-6 font-sans text-sm font-medium text-base transition-colors duration-150 hover:bg-accent hover:text-ink will-change-transform"
              >
                Photos
              </a>

              {spotifyHref ? (
                <a
                  ref={spotifyBtnRef}
                  href={spotifyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center rounded-[3px] border border-ink/18 bg-obsidian/45 px-5 font-sans text-sm font-medium text-ink transition-colors duration-150 hover:border-accent/70 hover:bg-accent/10 will-change-transform"
                >
                  Spotify playlist
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded-[3px] border border-ink/12 bg-obsidian/35 px-5 font-sans text-sm font-medium text-muted"
                >
                  Spotify playlist
                </button>
              )}
            </div>

            <div ref={dockWrapRef} className="mt-10 will-change-transform lg:mt-11">
              <SocialGlassDock align="start" />
            </div>
          </div>

          <div className="hidden lg:col-span-1 lg:block" aria-hidden="true" />

          <div ref={weatherWrapRef} className="flex min-w-0 flex-col gap-5 opacity-95 will-change-transform lg:col-span-6">
            <ConstantaWeather introPhase={introPhase} embedded />
            <LanyardPresence introPhase={introPhase} embedded />
          </div>
        </div>
      </div>
    </section>
  )
}
