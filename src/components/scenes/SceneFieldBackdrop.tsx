import { type MutableRefObject, useEffect, useRef, useState } from 'react'
import {
  computeSceneFieldMorph,
  createSceneField,
  dampSceneProgress,
  interpolateSceneGradient,
  type SceneFieldRenderer,
} from '../../lib/sceneField'
import { SCENE_HOLD_DURATION } from '../../utils/scrollHeader'
import { SCENES } from './shared'

export function SceneFieldBackdrop({
  targetProgressRef,
  activeIndex,
  reducedMotion,
}: {
  targetProgressRef: MutableRefObject<number>
  activeIndex: number
  reducedMotion: boolean
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const washRef = useRef<HTMLDivElement>(null)
  const [webglReady, setWebglReady] = useState(true)

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    const wash = washRef.current
    if (!wrap || !canvas) return
    let renderer: SceneFieldRenderer | null = null
    let rafId = 0
    let isVisible = false
    let isTabVisible = !document.hidden
    let renderedProgress = targetProgressRef.current
    let lastWashCss = ''
    const startTime = performance.now()
    let lastTime = startTime
    let lastHardwareDraw = 0
    let lastSoftwareDraw = 0

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect()
      const maxDim = renderer?.isSoftware ? 240 : 840
      const scale = Math.min(1, maxDim / Math.max(1, rect.width, rect.height))
      const w = Math.max(1, Math.round(rect.width * scale))
      const h = Math.max(1, Math.round(rect.height * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
    }

    const drawCurrent = (nowTime: number, forceGlDraw = false) => {
      const dt = Math.max(0, (nowTime - lastTime) / 1000)
      lastTime = nowTime
      renderedProgress = reducedMotion
        ? targetProgressRef.current
        : dampSceneProgress(renderedProgress, targetProgressRef.current, dt, 7.5)
      const elapsedSec = reducedMotion ? 1.4 : (nowTime - startTime) / 1000
      const morph = computeSceneFieldMorph(
        renderedProgress,
        SCENES.length,
        SCENE_HOLD_DURATION,
      )

      if (renderer) {
        if (!renderer.isSoftware || forceGlDraw || nowTime - lastSoftwareDraw >= 95) {
          lastSoftwareDraw = nowTime
          renderer.draw(elapsedSec, morph)
        }
      }

      if (wash) {
        const grad = interpolateSceneGradient(
          renderedProgress,
          SCENES.length,
          SCENE_HOLD_DURATION,
        )
        if (grad.cssBackground !== lastWashCss) {
          lastWashCss = grad.cssBackground
          wash.style.backgroundImage = grad.cssBackground
        }
      }
    }

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const canRunLoop = () => {
      if (reducedMotion || !isVisible || !isTabVisible) return false
      if (!renderer || renderer.isSoftware) {
        return Math.abs(targetProgressRef.current - renderedProgress) > 0.0005
      }
      return true
    }

    const startLoop = () => {
      if (!canRunLoop() || rafId !== 0) return
      lastTime = performance.now()
      const loop = (nowTime: number) => {
        if (!isVisible || !isTabVisible || reducedMotion) {
          rafId = 0
          return
        }

        const isMorphing =
          Math.abs(targetProgressRef.current - renderedProgress) > 0.0005

        if (!renderer || renderer.isSoftware) {
          drawCurrent(nowTime)
          if (Math.abs(targetProgressRef.current - renderedProgress) <= 0.0005) {
            renderedProgress = targetProgressRef.current
            drawCurrent(nowTime, true)
            rafId = 0
            return
          }
          rafId = window.requestAnimationFrame(loop)
          return
        }

        if (isMorphing || nowTime - lastHardwareDraw >= 32) {
          lastHardwareDraw = nowTime
          drawCurrent(nowTime)
        }
        rafId = window.requestAnimationFrame(loop)
      }
      rafId = window.requestAnimationFrame(loop)
    }

    const initField = () => {
      try {
        renderer?.dispose()
        renderer = createSceneField(canvas)
        if (!renderer) {
          setWebglReady(false)
          drawCurrent(performance.now())
          startLoop()
          return
        }
        setWebglReady(true)
        syncSize()
        drawCurrent(performance.now())
        startLoop()
      } catch {
        renderer = null
        setWebglReady(false)
        drawCurrent(performance.now())
        startLoop()
      }
    }

    const onContextLost = (e: Event) => {
      e.preventDefault()
      renderer = null
      setWebglReady(false)
      stopLoop()
    }

    const onContextRestored = () => {
      initField()
    }

    const onScrollWake = () => {
      if (!isVisible || !isTabVisible || reducedMotion) return
      if (rafId === 0) {
        startLoop()
      }
    }

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden
      if (!isTabVisible) {
        stopLoop()
      } else if (isVisible) {
        renderedProgress = targetProgressRef.current
        drawCurrent(performance.now())
        startLoop()
      }
    }

    let initialized = false
    const ensureInitialized = () => {
      if (initialized) return
      initialized = true
      initField()
    }

    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)
    window.addEventListener('scroll', onScrollWake, { passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)

    const io = new IntersectionObserver(
      (entries) => {
        const nextVisible = entries[0]?.isIntersecting ?? false
        if (nextVisible && !isVisible) {
          isVisible = true
          ensureInitialized()
          renderedProgress = targetProgressRef.current
          drawCurrent(performance.now())
          startLoop()
        } else if (!nextVisible && isVisible) {
          isVisible = false
          stopLoop()
        }
      },
      { rootMargin: '400px 0px', threshold: 0.01 },
    )
    io.observe(wrap)

    const ro = new ResizeObserver(() => {
      if (!initialized) return
      syncSize()
      if (isVisible || reducedMotion) {
        drawCurrent(performance.now())
      }
    })
    ro.observe(canvas)

    return () => {
      stopLoop()
      io.disconnect()
      ro.disconnect()
      window.removeEventListener('scroll', onScrollWake)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      renderer?.dispose()
      renderer = null
    }
  }, [reducedMotion, targetProgressRef])

  const initialGradient = interpolateSceneGradient(
    activeIndex / (SCENES.length - 1 + SCENE_HOLD_DURATION),
    SCENES.length,
    SCENE_HOLD_DURATION,
  )

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      data-testid="scene-field-backdrop"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full ${webglReady ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={washRef}
        className={`absolute inset-0 transition-opacity duration-300 ${
          webglReady ? 'opacity-80' : 'opacity-100'
        }`}
        style={{
          backgroundImage: initialGradient.cssBackground,
        }}
      />
    </div>
  )
}
