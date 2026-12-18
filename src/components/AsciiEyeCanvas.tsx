import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import {
  ASCII_EYE_RAMP,
  createAsciiEyeShaderEngine,
  EYE_SHADE_LEVELS,
  type EyeShaderFrame,
} from '../utils/asciiEyeShader'
import {
  sampleAsciiEyeSeedsFromFrame,
  type AsciiEyeSplitPayload,
} from '../utils/telemetryField'

interface AsciiEyeCanvasProps {
  paused?: boolean
  reducedMotion?: boolean
}

export interface AsciiEyeCanvasHandle {
  captureEyeSplit: () => AsciiEyeSplitPayload | null
}

const COLS = 70
const ROWS = 26
const CELL_W = 10
const CELL_H = 16.5
const LOGICAL_W = COLS * CELL_W
const LOGICAL_H = ROWS * CELL_H

const MONOCHROME_SHADES: readonly string[] = Array.from(
  { length: EYE_SHADE_LEVELS },
  (_, level) => {
    const t = level / (EYE_SHADE_LEVELS - 1)
    const r = Math.round(9 + (244 - 9) * t)
    const g = Math.round(9 + (244 - 9) * t)
    const b = Math.round(11 + (240 - 11) * t)
    return `rgb(${r}, ${g}, ${b})`
  },
)

export const AsciiEyeCanvas = forwardRef<AsciiEyeCanvasHandle, AsciiEyeCanvasProps>(
  function AsciiEyeCanvas({ paused = false, reducedMotion = false }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const engineRef = useRef<ReturnType<typeof createAsciiEyeShaderEngine> | null>(
      null,
    )
    const lastFrameRef = useRef<EyeShaderFrame | null>(null)
    const elapsedRef = useRef(0)

    useImperativeHandle(
      ref,
      () => ({
        captureEyeSplit: () => {
          const canvas = canvasRef.current
          if (!canvas) return null
          const rect = canvas.getBoundingClientRect()
          if (rect.width <= 0 || rect.height <= 0) return null

          let frame = lastFrameRef.current
          if (!frame) {
            if (!engineRef.current) {
              engineRef.current = createAsciiEyeShaderEngine({
                cols: COLS,
                rows: ROWS,
                cellWidth: CELL_W,
                cellHeight: CELL_H,
              })
            }
            frame = engineRef.current.renderFrame(elapsedRef.current || 1.2, 0)
            lastFrameRef.current = frame
          }

          return sampleAsciiEyeSeedsFromFrame({
            cols: frame.cols,
            rows: frame.rows,
            cellWidth: CELL_W,
            cellHeight: CELL_H,
            glyphIndices: frame.glyphIndices,
            shades: frame.shades,
            rectLeft: rect.left,
            rectTop: rect.top,
            rectWidth: rect.width,
            rectHeight: rect.height,
          })
        },
      }),
      [],
    )

    useEffect(() => {
      const canvas = canvasRef.current
      if (!canvas) return

      if (!engineRef.current) {
        engineRef.current = createAsciiEyeShaderEngine({
          cols: COLS,
          rows: ROWS,
          cellWidth: CELL_W,
          cellHeight: CELL_H,
        })
      }
      const engine = engineRef.current

      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(LOGICAL_W * dpr)
      canvas.height = Math.round(LOGICAL_H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.font =
        '700 13.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const buckets: number[][] = Array.from({ length: EYE_SHADE_LEVELS }, () => [])

      const paintFrame = (tSec: number, dtSec: number) => {
        const frame = engine.renderFrame(tSec, dtSec)
        lastFrameRef.current = frame
        ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H)

        for (let i = 0; i < EYE_SHADE_LEVELS; i += 1) {
          buckets[i].length = 0
        }

        const { glyphIndices, shades } = frame
        const total = COLS * ROWS
        for (let idx = 0; idx < total; idx += 1) {
          const gIdx = glyphIndices[idx]
          if (gIdx === 0) continue
          buckets[shades[idx]].push(idx)
        }

        for (let shade = 1; shade < EYE_SHADE_LEVELS; shade += 1) {
          const cells = buckets[shade]
          if (cells.length === 0) continue
          ctx.fillStyle = MONOCHROME_SHADES[shade]
          for (let k = 0; k < cells.length; k += 1) {
            const idx = cells[k]
            const r = Math.floor(idx / COLS)
            const c = idx - r * COLS
            const ch = ASCII_EYE_RAMP[glyphIndices[idx]]
            ctx.fillText(ch, (c + 0.5) * CELL_W, (r + 0.5) * CELL_H)
          }
        }
      }

      if (reducedMotion) {
        paintFrame(1.5, 0)
        return
      }

      paintFrame(elapsedRef.current, 0)

      if (paused) {
        return
      }

      let lastTime = performance.now()
      let lastDraw = lastTime
      let rafId = 0

      const loop = (now: number) => {
        if (document.hidden) {
          rafId = 0
          return
        }
        const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000))
        lastTime = now

        if (now - lastDraw >= 32) {
          const stepDt = Math.min(0.1, (now - lastDraw) / 1000)
          lastDraw = now
          elapsedRef.current += stepDt
          paintFrame(elapsedRef.current, stepDt || dt)
        }

        rafId = window.requestAnimationFrame(loop)
      }

      const startLoop = () => {
        if (document.hidden || rafId !== 0) return
        lastTime = performance.now()
        lastDraw = lastTime
        rafId = window.requestAnimationFrame(loop)
      }

      const onVisibilityChange = () => {
        if (document.hidden) {
          if (rafId !== 0) {
            window.cancelAnimationFrame(rafId)
            rafId = 0
          }
        } else {
          startLoop()
        }
      }

      document.addEventListener('visibilitychange', onVisibilityChange)
      startLoop()
      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange)
        if (rafId !== 0) window.cancelAnimationFrame(rafId)
      }
    }, [paused, reducedMotion])

    return (
      <canvas
        ref={canvasRef}
        data-testid="intro-ascii-eye-canvas"
        aria-hidden="true"
        className="h-auto w-full max-w-[min(92vw,720px)] max-h-[46vh] object-contain"
      />
    )
  },
)
