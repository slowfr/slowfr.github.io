import { useEffect, useRef } from 'react'
import type { WeatherSceneKind } from '../utils/telemetry'

interface WeatherConditionIconProps {
  scene: WeatherSceneKind
  isDay: boolean
  reducedMotion: boolean
}

export function WeatherConditionIcon({
  scene,
  isDay,
  reducedMotion,
}: WeatherConditionIconProps) {
  const cloudPath =
    'M6.2 13.5h6.6a2.4 2.4 0 0 0 .35-4.77A3.6 3.6 0 0 0 6.1 7.6a2.8 2.8 0 0 0 .1 5.9Z'

  return (
    <svg
      viewBox="0 0 18 18"
      aria-hidden="true"
      data-testid="constanta-weather-icon"
      data-weather-scene={scene}
      className="h-[18px] w-[18px] shrink-0 overflow-visible"
    >
      {scene === 'clear' && isDay && (
        <g>
          <circle
            cx="9"
            cy="9"
            r="3.2"
            fill="rgba(244, 244, 240, 0.14)"
            stroke="#f4f4f0"
            strokeWidth="1.25"
          />
          <g
            stroke="#f4f4f0"
            strokeOpacity="0.82"
            strokeWidth="1.2"
            strokeLinecap="round"
          >
            <line x1="9" y1="2.2" x2="9" y2="3.8" />
            <line x1="9" y1="14.2" x2="9" y2="15.8" />
            <line x1="2.2" y1="9" x2="3.8" y2="9" />
            <line x1="14.2" y1="9" x2="15.8" y2="9" />
            <line x1="4.2" y1="4.2" x2="5.3" y2="5.3" />
            <line x1="12.7" y1="12.7" x2="13.8" y2="13.8" />
            <line x1="13.8" y1="4.2" x2="12.7" y2="5.3" />
            <line x1="5.3" y1="12.7" x2="4.2" y2="13.8" />
            {!reducedMotion && (
              <animateTransform
                attributeName="transform"
                type="rotate"
                from="0 9 9"
                to="360 9 9"
                dur="24s"
                repeatCount="indefinite"
              />
            )}
          </g>
        </g>
      )}

      {scene === 'clear' && !isDay && (
        <g>
          <path
            d="M11.8 12.6a4.4 4.4 0 0 1-5.9-5.9 4.5 4.5 0 1 0 5.9 5.9Z"
            fill="rgba(244, 244, 240, 0.12)"
            stroke="#f4f4f0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="13.2" cy="4.8" r="0.8" fill="#f4f4f0">
            {!reducedMotion && (
              <animate
                attributeName="opacity"
                values="0.3;1;0.3"
                dur="3.2s"
                repeatCount="indefinite"
              />
            )}
          </circle>
          <circle cx="14.6" cy="8.2" r="0.55" fill="#a1a1aa">
            {!reducedMotion && (
              <animate
                attributeName="opacity"
                values="0.8;0.25;0.8"
                dur="2.6s"
                repeatCount="indefinite"
              />
            )}
          </circle>
        </g>
      )}

      {scene === 'partly-cloudy' && (
        <g>
          {isDay ? (
            <g>
              <circle
                cx="12.3"
                cy="6.1"
                r="2.2"
                fill="rgba(215, 25, 33, 0.2)"
                stroke="#f4f4f0"
                strokeOpacity="0.85"
                strokeWidth="1.1"
              />
              <line
                x1="12.3"
                y1="2.2"
                x2="12.3"
                y2="3"
                stroke="#f4f4f0"
                strokeOpacity="0.65"
                strokeWidth="1.05"
                strokeLinecap="round"
              />
              <line
                x1="15.3"
                y1="6.1"
                x2="16.1"
                y2="6.1"
                stroke="#f4f4f0"
                strokeOpacity="0.65"
                strokeWidth="1.05"
                strokeLinecap="round"
              />
              <line
                x1="14.5"
                y1="3.4"
                x2="15"
                y2="2.9"
                stroke="#f4f4f0"
                strokeOpacity="0.65"
                strokeWidth="1.05"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <path
              d="M13.8 7.8a2.7 2.7 0 0 1-3.3-3.3 2.8 2.8 0 1 0 3.3 3.3Z"
              fill="rgba(244, 244, 240, 0.14)"
              stroke="#f4f4f0"
              strokeOpacity="0.78"
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
          )}
          <g>
            <path
              d={cloudPath}
              fill="rgba(17, 17, 19, 0.85)"
              stroke="#f4f4f0"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {!reducedMotion && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0; 0.7 0; 0 0"
                dur="6s"
                repeatCount="indefinite"
              />
            )}
          </g>
        </g>
      )}

      {scene === 'cloudy' && (
        <g>
          <path
            d="M8.8 9.2h4.9a1.8 1.8 0 0 0 .2-3.58 2.7 2.7 0 0 0-5.2-.7"
            fill="none"
            stroke="#a1a1aa"
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g>
            <path
              d={cloudPath}
              fill="rgba(244, 244, 240, 0.08)"
              stroke="#f4f4f0"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {!reducedMotion && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values="-0.4 0; 0.6 0; -0.4 0"
                dur="7s"
                repeatCount="indefinite"
              />
            )}
          </g>
        </g>
      )}

      {scene === 'fog' && (
        <g strokeLinecap="round" strokeWidth="1.2">
          <line x1="3" y1="6" x2="13.5" y2="6" stroke="#f4f4f0" strokeOpacity="0.8">
            {!reducedMotion && (
              <animate
                attributeName="x1"
                values="3;4.2;3"
                dur="5s"
                repeatCount="indefinite"
              />
            )}
          </line>
          <line x1="4.5" y1="9.2" x2="15.2" y2="9.2" stroke="#a1a1aa">
            {!reducedMotion && (
              <animate
                attributeName="x2"
                values="15.2;13.8;15.2"
                dur="6s"
                repeatCount="indefinite"
              />
            )}
          </line>
          <line x1="2.8" y1="12.4" x2="12.8" y2="12.4" stroke="#f4f4f0" strokeOpacity="0.65">
            {!reducedMotion && (
              <animate
                attributeName="x1"
                values="2.8;3.8;2.8"
                dur="4.5s"
                repeatCount="indefinite"
              />
            )}
          </line>
        </g>
      )}

      {(scene === 'rain' || scene === 'drizzle') && (
        <g>
          <path
            d="M5.4 10.6h7.2a2.2 2.2 0 0 0 .3-4.38A3.35 3.35 0 0 0 6.3 5.2a2.55 2.55 0 0 0-.9 5.4Z"
            fill="rgba(244, 244, 240, 0.08)"
            stroke="#f4f4f0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {[
            { x: 6.2, delay: '0s' },
            { x: 9.0, delay: '0.32s' },
            { x: 11.8, delay: '0.64s' },
          ].map((drop) => (
            <line
              key={drop.x}
              x1={drop.x}
              y1="12.4"
              x2={drop.x - 0.6}
              y2={scene === 'rain' ? '15.1' : '14.1'}
              stroke="#f4f4f0"
              strokeOpacity="0.82"
              strokeWidth="1.15"
              strokeLinecap="round"
            >
              {!reducedMotion && (
                <>
                  <animate
                    attributeName="y1"
                    values="11.6;14.2"
                    dur={scene === 'rain' ? '0.75s' : '1.05s'}
                    begin={drop.delay}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="y2"
                    values={scene === 'rain' ? '14;16.6' : '13;15.6'}
                    dur={scene === 'rain' ? '0.75s' : '1.05s'}
                    begin={drop.delay}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0;0.95;0"
                    dur={scene === 'rain' ? '0.75s' : '1.05s'}
                    begin={drop.delay}
                    repeatCount="indefinite"
                  />
                </>
              )}
            </line>
          ))}
        </g>
      )}

      {scene === 'snow' && (
        <g>
          <path
            d="M5.4 10.6h7.2a2.2 2.2 0 0 0 .3-4.38A3.35 3.35 0 0 0 6.3 5.2a2.55 2.55 0 0 0-.9 5.4Z"
            fill="rgba(244, 244, 240, 0.08)"
            stroke="#f4f4f0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {[
            { cx: 6.2, delay: '0s' },
            { cx: 9.0, delay: '0.55s' },
            { cx: 11.8, delay: '1.05s' },
          ].map((flake) => (
            <circle key={flake.cx} cx={flake.cx} cy="13.6" r="0.9" fill="#f4f4f0">
              {!reducedMotion && (
                <>
                  <animate
                    attributeName="cy"
                    values="12;16.2"
                    dur="1.65s"
                    begin={flake.delay}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0;0.95;0"
                    dur="1.65s"
                    begin={flake.delay}
                    repeatCount="indefinite"
                  />
                </>
              )}
            </circle>
          ))}
        </g>
      )}

      {scene === 'thunderstorm' && (
        <g>
          <path
            d="M5.4 10.4h7.2a2.2 2.2 0 0 0 .3-4.38A3.35 3.35 0 0 0 6.3 5.0a2.55 2.55 0 0 0-.9 5.4Z"
            fill="rgba(244, 244, 240, 0.1)"
            stroke="#f4f4f0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polyline
            points="9.4,10.6 7.8,13.3 9.7,13.3 8.4,16.1"
            fill="none"
            stroke="#d71921"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {!reducedMotion && (
              <animate
                attributeName="opacity"
                values="0.5;1;0.35;0.95;0.5"
                dur="2.8s"
                repeatCount="indefinite"
              />
            )}
          </polyline>
        </g>
      )}

      {scene === 'unknown' && (
        <line
          x1="4.5"
          y1="9"
          x2="13.5"
          y2="9"
          stroke="#a1a1aa"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      )}
    </svg>
  )
}

interface DropParticle {
  x: number
  y: number
  speed: number
  length: number
  alpha: number
  drift: number
  radius: number
  phase: number
}

interface SplashRipple {
  x: number
  age: number
  duration: number
  maxRadius: number
}

function drawTopCloudCanopy(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  density: number,
  flashBoost: number,
) {
  const canopyBottom = Math.max(26, height * 0.27)

  const grad = ctx.createLinearGradient(0, 0, 0, canopyBottom * 1.45)
  const baseAlpha = Math.min(0.32, density * 0.18 + flashBoost * 0.18)
  grad.addColorStop(0, `rgba(244, 244, 240, ${baseAlpha.toFixed(3)})`)
  grad.addColorStop(0.55, `rgba(244, 244, 240, ${(baseAlpha * 0.45).toFixed(3)})`)
  grad.addColorStop(1, 'rgba(244, 244, 240, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, canopyBottom * 1.45)

  // Soft undulating cloud puffs hanging from the top edge
  const lobes = 7
  for (let i = 0; i < lobes; i += 1) {
    const frac = (i + 0.35) / lobes
    const cx = frac * width + Math.sin(timeSec * 0.45 + i * 1.3) * 8
    const cy = 6 + Math.cos(timeSec * 0.35 + i * 0.9) * 2.5
    const r = Math.max(24, width * (0.13 + (i % 3) * 0.03))
    const puff = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r)
    const puffAlpha = Math.min(0.28, density * 0.14 + flashBoost * 0.16)
    puff.addColorStop(0, `rgba(244, 244, 240, ${puffAlpha.toFixed(3)})`)
    puff.addColorStop(0.6, `rgba(244, 244, 240, ${(puffAlpha * 0.38).toFixed(3)})`)
    puff.addColorStop(1, 'rgba(244, 244, 240, 0)')
    ctx.fillStyle = puff
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

export function WeatherBoxBackdrop({
  scene,
  isDay,
  reducedMotion,
}: {
  scene: WeatherSceneKind
  isDay: boolean
  reducedMotion: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = 0
    let height = 0
    let dpr = 1
    let rafId = 0
    let isVisible = false
    let isTabVisible = !document.hidden
    let lastTime = performance.now()
    const startTime = lastTime

    let particles: DropParticle[] = []
    let splashes: SplashRipple[] = []

    const seedParticles = () => {
      particles = []
      splashes = []
      if (width <= 0 || height <= 0) return

      const count =
        scene === 'thunderstorm'
          ? 56
          : scene === 'rain'
            ? 44
            : scene === 'drizzle'
              ? 26
              : scene === 'snow'
                ? 36
                : scene === 'clear' && !isDay
                  ? 16
                  : 0

      for (let i = 0; i < count; i += 1) {
        const seed = i / Math.max(1, count)
        const randA = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1
        const randB = Math.abs(Math.sin((i + 7) * 78.233) * 19341.123) % 1
        const randC = Math.abs(Math.sin((i + 13) * 39.425) * 28471.719) % 1

        if (scene === 'snow') {
          particles.push({
            x: randA * width,
            y: randB * height,
            speed: 20 + randC * 26,
            length: 0,
            alpha: 0.2 + randB * 0.45,
            drift: 8 + randC * 12,
            radius: 0.9 + randC * 1.35,
            phase: seed * Math.PI * 2,
          })
        } else if (scene === 'clear' && !isDay) {
          particles.push({
            x: 12 + randA * Math.max(10, width - 24),
            y: 12 + randB * Math.max(10, height - 24),
            speed: 0.8 + randC * 1.4,
            length: 0,
            alpha: 0.25 + randB * 0.45,
            drift: 0,
            radius: 0.65 + randC * 0.65,
            phase: seed * Math.PI * 2,
          })
        } else {
          // Rain / Drizzle / Thunderstorm
          const isDrizzle = scene === 'drizzle'
          const isStorm = scene === 'thunderstorm'
          particles.push({
            x: randA * (width + 32),
            y: randB * height,
            speed: isDrizzle
              ? 135 + randC * 65
              : isStorm
                ? 280 + randC * 110
                : 220 + randC * 95,
            length: isDrizzle ? 6 + randC * 5 : isStorm ? 12 + randC * 8 : 9 + randC * 7,
            alpha: isDrizzle ? 0.11 + randB * 0.12 : 0.14 + randB * 0.18,
            drift: isDrizzle ? -14 : isStorm ? -44 : -26,
            radius: 0.85,
            phase: seed * Math.PI * 2,
          })
        }
      }
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      seedParticles()
    }

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      const t = (now - startTime) / 1000

      ctx.clearRect(0, 0, width, height)

      if (scene === 'clear') {
        if (isDay) {
          const sunX = width * 0.84
          const sunY = height * 0.18
          const pulse = 1 + Math.sin(t * 0.9) * 0.06
          const glow = ctx.createRadialGradient(
            sunX,
            sunY,
            4,
            sunX,
            sunY,
            width * 0.65 * pulse,
          )
          glow.addColorStop(0, 'rgba(244, 244, 240, 0.12)')
          glow.addColorStop(0.32, 'rgba(215, 25, 33, 0.045)')
          glow.addColorStop(1, 'rgba(244, 244, 240, 0)')
          ctx.fillStyle = glow
          ctx.fillRect(0, 0, width, height)

          // Soft angled sunbeams fanning from upper-right
          ctx.save()
          ctx.translate(sunX, sunY)
          for (let i = 0; i < 5; i += 1) {
            const angle = Math.PI * 0.58 + i * 0.2 + Math.sin(t * 0.45 + i) * 0.03
            const beamAlpha = 0.025 + Math.sin(t * 0.7 + i * 1.4) * 0.012
            ctx.save()
            ctx.rotate(angle)
            const beam = ctx.createLinearGradient(0, 0, width * 0.9, 0)
            beam.addColorStop(0, `rgba(244, 244, 240, ${beamAlpha.toFixed(3)})`)
            beam.addColorStop(1, 'rgba(244, 244, 240, 0)')
            ctx.fillStyle = beam
            ctx.beginPath()
            ctx.moveTo(0, -3)
            ctx.lineTo(width * 0.95, -24)
            ctx.lineTo(width * 0.95, 24)
            ctx.lineTo(0, 3)
            ctx.closePath()
            ctx.fill()
            ctx.restore()
          }
          ctx.restore()
        } else {
          // Crisp twinkling night stars
          for (const star of particles) {
            const tw = 0.45 + 0.55 * Math.sin(t * star.speed + star.phase)
            ctx.fillStyle = `rgba(244, 244, 240, ${(star.alpha * tw).toFixed(3)})`
            ctx.beginPath()
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      } else if (scene === 'partly-cloudy' || scene === 'cloudy') {
        if (scene === 'partly-cloudy') {
          const glowX = width * 0.8
          const glowY = height * 0.24
          const glowR = width * 0.5
          const glow = ctx.createRadialGradient(glowX, glowY, 2, glowX, glowY, glowR)
          glow.addColorStop(
            0,
            isDay ? 'rgba(244, 244, 240, 0.11)' : 'rgba(244, 244, 240, 0.075)',
          )
          if (isDay) {
            glow.addColorStop(0.35, 'rgba(215, 25, 33, 0.04)')
          }
          glow.addColorStop(1, 'rgba(244, 244, 240, 0)')
          ctx.fillStyle = glow
          ctx.fillRect(0, 0, width, height)
        }

        const cloudCount = scene === 'cloudy' ? 5 : 3
        for (let i = 0; i < cloudCount; i += 1) {
          const speed = 6 + i * 2.2
          const span = width + 140
          const cx = ((t * speed + i * (span / cloudCount)) % span) - 70
          const cy = height * (0.14 + (i % 3) * 0.11) + Math.sin(t * 0.5 + i) * 3
          const rx = width * (scene === 'cloudy' ? 0.34 : 0.26)
          const puff = ctx.createRadialGradient(cx, cy, rx * 0.12, cx, cy, rx)
          const alpha = scene === 'cloudy' ? 0.11 : 0.085
          puff.addColorStop(0, `rgba(244, 244, 240, ${alpha})`)
          puff.addColorStop(0.55, `rgba(244, 244, 240, ${(alpha * 0.45).toFixed(3)})`)
          puff.addColorStop(1, 'rgba(244, 244, 240, 0)')
          ctx.fillStyle = puff
          ctx.beginPath()
          ctx.ellipse(cx, cy, rx, rx * 0.48, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      } else if (scene === 'fog') {
        for (let i = 0; i < 4; i += 1) {
          const bandY = height * (0.18 + i * 0.21) + Math.sin(t * 0.45 + i * 1.4) * 5
          const driftX = Math.sin(t * (0.28 + i * 0.07) + i * 2.1) * (width * 0.18)
          const bandH = height * 0.26
          const grad = ctx.createRadialGradient(
            width * 0.5 + driftX,
            bandY,
            10,
            width * 0.5 + driftX,
            bandY,
            width * 0.72,
          )
          const a = 0.06 + (i % 2) * 0.025
          grad.addColorStop(0, `rgba(244, 244, 240, ${a.toFixed(3)})`)
          grad.addColorStop(0.65, `rgba(244, 244, 240, ${(a * 0.45).toFixed(3)})`)
          grad.addColorStop(1, 'rgba(244, 244, 240, 0)')
          ctx.fillStyle = grad
          ctx.fillRect(0, bandY - bandH, width, bandH * 2)
        }
      } else if (scene === 'snow') {
        drawTopCloudCanopy(ctx, width, height, t, 0.72, 0)
        const cloudLine = Math.max(20, height * 0.16)

        for (const p of particles) {
          if (!reducedMotion) {
            p.y += p.speed * dt
            if (p.y > height + 4) {
              p.y = cloudLine - 4
              p.x = ((p.x + width * 0.37) % width + width) % width
            }
          }
          const swayX = p.x + Math.sin(t * 1.4 + p.phase) * p.drift
          const topFade = Math.min(1, Math.max(0, (p.y - cloudLine * 0.5) / 14))
          const bottomFade = Math.min(1, Math.max(0, (height - p.y) / 18))
          const alpha = p.alpha * topFade * bottomFade
          if (alpha <= 0.01) continue

          ctx.fillStyle = `rgba(244, 244, 240, ${alpha.toFixed(3)})`
          ctx.beginPath()
          ctx.arc(swayX, p.y, p.radius, 0, Math.PI * 2)
          ctx.fill()
        }
      } else if (
        scene === 'rain' ||
        scene === 'drizzle' ||
        scene === 'thunderstorm'
      ) {
        // Periodic subtle lightning flash on thunderstorm
        let flashBoost = 0
        if (scene === 'thunderstorm' && !reducedMotion) {
          const cycle = t % 5.4
          if (cycle > 4.9 && cycle < 5.15) {
            flashBoost = Math.sin(((cycle - 4.9) / 0.25) * Math.PI) * 0.9
          } else if (cycle > 5.2 && cycle < 5.36) {
            flashBoost = Math.sin(((cycle - 5.2) / 0.16) * Math.PI) * 0.55
          }
        }

        drawTopCloudCanopy(
          ctx,
          width,
          height,
          t,
          scene === 'drizzle' ? 0.55 : scene === 'thunderstorm' ? 1 : 0.85,
          flashBoost,
        )

        if (flashBoost > 0.25) {
          ctx.strokeStyle = `rgba(215, 25, 33, ${(flashBoost * 0.45).toFixed(3)})`
          ctx.lineWidth = 1.2
          ctx.beginPath()
          const bx = width * 0.72
          ctx.moveTo(bx, 4)
          ctx.lineTo(bx - 7, 15)
          ctx.lineTo(bx - 2, 16)
          ctx.lineTo(bx - 9, 28)
          ctx.stroke()
        }

        const cloudOriginY = Math.max(20, height * 0.16)
        ctx.lineCap = 'round'
        ctx.lineWidth = scene === 'drizzle' ? 0.8 : 0.95

        for (const p of particles) {
          if (!reducedMotion) {
            p.y += p.speed * dt
            p.x += p.drift * dt
            if (p.y - p.length > height) {
              if (scene !== 'drizzle' && splashes.length < 18) {
                splashes.push({
                  x: p.x,
                  age: 0,
                  duration: 0.28,
                  maxRadius: scene === 'thunderstorm' ? 5.5 : 4,
                })
              }
              p.y = cloudOriginY
              p.x = ((p.x + width * 0.31) % (width + 36) + (width + 36)) % (width + 36)
            }
          }

          const topFade = Math.min(1, Math.max(0, (p.y - cloudOriginY) / 14))
          const alpha = p.alpha * topFade
          if (alpha <= 0.01) continue

          const dx = (p.drift / p.speed) * p.length
          ctx.strokeStyle = `rgba(244, 244, 240, ${alpha.toFixed(3)})`
          ctx.beginPath()
          ctx.moveTo(p.x, p.y - p.length)
          ctx.lineTo(p.x + dx, p.y)
          ctx.stroke()
        }

        // Bottom splash ripples for rain / thunderstorm
        if (splashes.length > 0 && !reducedMotion) {
          const nextSplashes: SplashRipple[] = []
          for (const s of splashes) {
            s.age += dt
            if (s.age >= s.duration) continue
            const p = s.age / s.duration
            const r = 1 + p * s.maxRadius
            const alpha = (1 - p) * 0.28
            ctx.strokeStyle = `rgba(244, 244, 240, ${alpha.toFixed(3)})`
            ctx.lineWidth = 0.85
            ctx.beginPath()
            ctx.ellipse(s.x, height - 2, r, r * 0.34, 0, 0, Math.PI * 2)
            ctx.stroke()
            nextSplashes.push(s)
          }
          splashes = nextSplashes
        }
      }
    }

    resize()

    const ro = new ResizeObserver(() => {
      resize()
      if (reducedMotion) {
        drawFrame(performance.now())
      }
    })
    ro.observe(canvas)

    const loop = (now: number) => {
      rafId = 0
      if (!isVisible || !isTabVisible || reducedMotion) return
      drawFrame(now)
      rafId = window.requestAnimationFrame(loop)
    }

    const startLoop = () => {
      if (isVisible && isTabVisible && !reducedMotion && rafId === 0) {
        lastTime = performance.now()
        rafId = window.requestAnimationFrame(loop)
      }
    }

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = Boolean(entry?.isIntersecting)
        if (isVisible) {
          startLoop()
        } else {
          stopLoop()
        }
      },
      { threshold: 0.05 },
    )
    io.observe(canvas)

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden
      if (!isTabVisible) {
        stopLoop()
      } else {
        startLoop()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    drawFrame(performance.now())

    return () => {
      stopLoop()
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [scene, isDay, reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="constanta-weather-backdrop"
      data-weather-scene={scene}
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}
