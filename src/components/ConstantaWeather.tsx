import { useGSAP } from '@gsap/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { gsap } from '../lib/gsap'
import {
  buildMoonDiscPath,
  calculateMoonPhase,
  calculateSolarArcState,
  calculateWindBars,
  computeNetworkClockOrigin,
  CONSTANTA_TIME_URL,
  CONSTANTA_WEATHER_URL,
  convertTemperature,
  EMPTY_WEATHER,
  FALLBACK_TIME_TRACE_URL,
  formatConstantaClock,
  formatConstantaDate,
  formatFeelsLikeText,
  formatTemperatureParts,
  getNextSecondTickDelayMs,
  getSyncedEpochMs,
  getWeatherLabel,
  parseCloudflareTraceTimestamp,
  parseTimeNowResponse,
  parseWeatherResponse,
  resolveWeatherScene,
  type TemperatureUnit,
  type WeatherSnapshot,
} from '../utils/telemetry'
import {
  WeatherBoxBackdrop,
  WeatherConditionIcon,
} from './WeatherConditionVisuals'

const DUAL_REEL_DIGITS = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
] as const
const REFRESH_INTERVAL_MS = 15 * 60 * 1000
const TIME_RESYNC_INTERVAL_MS = 5 * 60 * 1000

export function ConstantaWeather() {
  const clusterRef = useRef<HTMLDivElement>(null)
  const [weather, setWeather] = useState<WeatherSnapshot>(EMPTY_WEATHER)
  const [now, setNow] = useState<Date>(() => new Date())
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  const [is12Hour, setIs12Hour] = useState<boolean>(false)
  const [tempUnit, setTempUnit] = useState<TemperatureUnit>('C')
  const prevClockDigitsRef = useRef<number[]>([])
  const hasMountedRef = useRef<boolean>(false)
  const periodWrapRef = useRef<HTMLSpanElement>(null)
  const periodInnerRef = useRef<HTMLSpanElement>(null)
  const periodMountedRef = useRef<boolean>(false)
  const periodTimelineRef = useRef<gsap.core.Timeline | null>(null)
  const tempUnitRef = useRef<HTMLSpanElement>(null)
  const feelsLikeRef = useRef<HTMLParagraphElement>(null)
  const tempUnitMountedRef = useRef<boolean>(false)
  const clockOriginRef = useRef<number | null>(null)

  const getSyncedNow = useCallback(
    () =>
      new Date(
        getSyncedEpochMs(clockOriginRef.current, performance.now(), Date.now()),
      ),
    [],
  )

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    let mounted = true
    let activeController: AbortController | null = null
    let tickTimerId = 0

    const scheduleNextTick = () => {
      window.clearTimeout(tickTimerId)
      const currentMs = getSyncedEpochMs(
        clockOriginRef.current,
        performance.now(),
        Date.now(),
      )
      tickTimerId = window.setTimeout(() => {
        if (!mounted) return
        setNow(getSyncedNow())
        scheduleNextTick()
      }, getNextSecondTickDelayMs(currentMs))
    }

    const syncRealClock = async () => {
      activeController?.abort()
      const controller = new AbortController()
      activeController = controller

      const tryPrimary = async (): Promise<number | null> => {
        const t0 = performance.now()
        const res = await fetch(CONSTANTA_TIME_URL, {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!res.ok) return null
        const json: unknown = await res.json()
        const t1 = performance.now()
        const serverUtcMs = parseTimeNowResponse(json)
        if (serverUtcMs === null) return null
        return computeNetworkClockOrigin(serverUtcMs, t0, t1)
      }

      const tryFallback = async (): Promise<number | null> => {
        const t0 = performance.now()
        const res = await fetch(FALLBACK_TIME_TRACE_URL, {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!res.ok) return null
        const text = await res.text()
        const t1 = performance.now()
        const serverUtcMs = parseCloudflareTraceTimestamp(text)
        if (serverUtcMs === null) return null
        return computeNetworkClockOrigin(serverUtcMs, t0, t1)
      }

      try {
        let origin = await tryPrimary().catch(() => null)
        if (origin === null && !controller.signal.aborted) {
          origin = await tryFallback().catch(() => null)
        }
        if (mounted && !controller.signal.aborted && origin !== null) {
          clockOriginRef.current = origin
          setNow(getSyncedNow())
          scheduleNextTick()
        }
      } catch {
        // Keep existing monotonic clock estimate if offline
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncRealClock()
      }
    }

    scheduleNextTick()
    void syncRealClock()
    const resyncId = window.setInterval(() => {
      void syncRealClock()
    }, TIME_RESYNC_INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      mounted = false
      activeController?.abort()
      window.clearTimeout(tickTimerId)
      window.clearInterval(resyncId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [getSyncedNow])

  useEffect(() => {
    let mounted = true
    let activeController: AbortController | null = null

    const fetchWeather = async () => {
      activeController?.abort()
      const controller = new AbortController()
      activeController = controller
      try {
        const res = await fetch(CONSTANTA_WEATHER_URL, {
          signal: controller.signal,
        })
        if (!res.ok) {
          throw new Error(`Open-Meteo HTTP ${res.status}`)
        }
        const json: unknown = await res.json()
        if (mounted && !controller.signal.aborted) {
          setWeather(parseWeatherResponse(json))
        }
      } catch {
        if (mounted && !controller.signal.aborted) {
          setWeather(EMPTY_WEATHER)
        }
      }
    }

    void fetchWeather()
    const refreshId = window.setInterval(() => {
      void fetchWeather()
    }, REFRESH_INTERVAL_MS)

    return () => {
      mounted = false
      activeController?.abort()
      window.clearInterval(refreshId)
    }
  }, [])

  // Keep the optical-glass cluster free of 3D perspective transforms so backdrop-filter
  // refraction and its right-edge specular rim remain intact during and after hover.

  const activeTemperature = convertTemperature(weather.temperature, tempUnit)
  const tempDisplay = formatTemperatureParts(activeTemperature)

  useGSAP(
    () => {
      const card = clusterRef.current
      if (!card || !tempDisplay.available) return
      const reels = Array.from(
        card.querySelectorAll<HTMLElement>('[data-odometer-roll]'),
      )
      reels.forEach((reel, index) => {
        const digit = Number(reel.dataset.odometerRoll ?? '0')
        if (reducedMotion) {
          gsap.set(reel, { y: 0, yPercent: -digit * 5 })
          return
        }
        const targetPercent = digit === 0 ? -50 : -digit * 5
        gsap.fromTo(
          reel,
          { y: 0, yPercent: 0 },
          {
            y: 0,
            yPercent: targetPercent,
            delay: index * 0.035,
            duration: 0.55,
            ease: 'power2.out',
            overwrite: true,
            onComplete: () => {
              if (digit === 0) {
                gsap.set(reel, { yPercent: 0 })
              }
            },
          },
        )
      })
    },
    {
      scope: clusterRef,
      dependencies: [activeTemperature, tempUnit, reducedMotion, tempDisplay.available],
    },
  )

  useEffect(() => {
    if (!tempUnitMountedRef.current) {
      tempUnitMountedRef.current = true
      return
    }
    if (reducedMotion) return
    const unitEl = tempUnitRef.current
    const feelsEl = feelsLikeRef.current
    if (unitEl) {
      gsap.fromTo(
        unitEl,
        { y: 4, opacity: 0.35 },
        { y: 0, opacity: 1, duration: 0.28, ease: 'power2.out', overwrite: true },
      )
    }
    if (feelsEl) {
      gsap.fromTo(
        feelsEl,
        { y: 2, opacity: 0.35 },
        { y: 0, opacity: 1, duration: 0.28, ease: 'power2.out', overwrite: true },
      )
    }
  }, [tempUnit, reducedMotion])

  const handleToggleTempUnit = () => {
    setTempUnit((prev) => (prev === 'C' ? 'F' : 'C'))
  }

  const clockInfo = formatConstantaClock(now, is12Hour ? '12h' : '24h')

  const spinAllReels = useCallback(
    (targetDigits: number[]) => {
      const card = clusterRef.current
      if (!card) return
      const reels = Array.from(
        card.querySelectorAll<HTMLElement>('[data-clock-reel]'),
      )
      if (reels.length === 0) return

      reels.forEach((reel, index) => {
        const digit = targetDigits[index] ?? 0
        if (reducedMotion) {
          gsap.set(reel, { y: 0, yPercent: -digit * 5 })
          return
        }
        const targetPercent = digit === 0 ? -50 : -digit * 5
        gsap.fromTo(
          reel,
          { y: 0, yPercent: 0 },
          {
            y: 0,
            yPercent: targetPercent,
            delay: index * 0.035,
            duration: 0.55,
            ease: 'power2.out',
            overwrite: true,
            onComplete: () => {
              if (digit === 0) {
                gsap.set(reel, { yPercent: 0 })
              }
            },
          },
        )
      })
      prevClockDigitsRef.current = [...targetDigits]
    },
    [reducedMotion],
  )

  useEffect(() => {
    const card = clusterRef.current
    const initialDigits = [
      Number(clockInfo.hours[0] ?? '0'),
      Number(clockInfo.hours[1] ?? '0'),
      Number(clockInfo.minutes[0] ?? '0'),
      Number(clockInfo.minutes[1] ?? '0'),
      Number(clockInfo.seconds[0] ?? '0'),
      Number(clockInfo.seconds[1] ?? '0'),
    ]
    // Run fraction-of-a-second odometer entrance spin once on initial load
    spinAllReels(initialDigits)
    hasMountedRef.current = true
    return () => {
      hasMountedRef.current = false
      if (card) {
        gsap.killTweensOf(card.querySelectorAll('[data-clock-reel]'))
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!hasMountedRef.current) return
    const card = clusterRef.current
    if (!card) return
    const reels = Array.from(
      card.querySelectorAll<HTMLElement>('[data-clock-reel]'),
    )
    if (reels.length === 0) return

    const targetDigits = [
      Number(clockInfo.hours[0] ?? '0'),
      Number(clockInfo.hours[1] ?? '0'),
      Number(clockInfo.minutes[0] ?? '0'),
      Number(clockInfo.minutes[1] ?? '0'),
      Number(clockInfo.seconds[0] ?? '0'),
      Number(clockInfo.seconds[1] ?? '0'),
    ]

    const prev = prevClockDigitsRef.current
    reels.forEach((reel, index) => {
      const nextDigit = targetDigits[index] ?? 0
      const prevDigit = prev[index] ?? nextDigit

      if (reducedMotion) {
        gsap.set(reel, { y: 0, yPercent: -nextDigit * 5 })
        return
      }

      if (nextDigit === prevDigit) {
        // Unchanged reel: lock firmly at current digit, preventing revert to 0
        gsap.set(reel, { y: 0, yPercent: -nextDigit * 5 })
        return
      }

      if (nextDigit < prevDigit) {
        // Roll forward past 10th digit then reset to top digit
        gsap.fromTo(
          reel,
          { y: 0, yPercent: -prevDigit * 5 },
          {
            y: 0,
            yPercent: -(nextDigit + 10) * 5,
            duration: 0.32,
            ease: 'power2.out',
            overwrite: true,
            onComplete: () => {
              gsap.set(reel, { yPercent: -nextDigit * 5 })
            },
          },
        )
      } else {
        gsap.fromTo(
          reel,
          { y: 0, yPercent: -prevDigit * 5 },
          {
            y: 0,
            yPercent: -nextDigit * 5,
            duration: 0.32,
            ease: 'power2.out',
            overwrite: true,
          },
        )
      }
    })

    prevClockDigitsRef.current = targetDigits
  }, [clockInfo.hours, clockInfo.minutes, clockInfo.seconds, reducedMotion])

  useEffect(() => {
    const wrap = periodWrapRef.current
    const inner = periodInnerRef.current
    if (!wrap || !inner) return

    periodTimelineRef.current?.kill()

    if (!periodMountedRef.current) {
      periodMountedRef.current = true
      if (is12Hour) {
        gsap.set(wrap, { width: 'auto', marginLeft: 6, opacity: 1 })
        gsap.set(inner, { x: 0, scale: 1, filter: 'blur(0px)' })
      } else {
        gsap.set(wrap, { width: 0, marginLeft: 0, opacity: 0 })
        gsap.set(inner, { x: -10, scale: 0.72, filter: 'blur(3px)' })
      }
      return
    }

    if (reducedMotion) {
      if (is12Hour) {
        gsap.set(wrap, { width: 'auto', marginLeft: 6, opacity: 1 })
        gsap.set(inner, { x: 0, scale: 1, filter: 'blur(0px)' })
      } else {
        gsap.set(wrap, { width: 0, marginLeft: 0, opacity: 0 })
        gsap.set(inner, { x: -10, scale: 0.72, filter: 'blur(3px)' })
      }
      return
    }

    if (is12Hour) {
      const targetWidth = Math.ceil(inner.offsetWidth) + 1
      const tl = gsap.timeline()
      periodTimelineRef.current = tl
      tl.to(
        wrap,
        {
          width: targetWidth,
          marginLeft: 6,
          opacity: 1,
          duration: 0.48,
          ease: 'power3.out',
          onComplete: () => {
            gsap.set(wrap, { width: 'auto' })
          },
        },
        0,
      )
      tl.fromTo(
        inner,
        { x: -10, scale: 0.72, filter: 'blur(3px)' },
        {
          x: 0,
          scale: 1,
          filter: 'blur(0px)',
          duration: 0.48,
          ease: 'power3.out',
        },
        0,
      )
    } else {
      const startWidth = wrap.getBoundingClientRect().width
      gsap.set(wrap, { width: startWidth })
      const tl = gsap.timeline()
      periodTimelineRef.current = tl
      tl.to(
        wrap,
        {
          width: 0,
          marginLeft: 0,
          opacity: 0,
          duration: 0.42,
          ease: 'power3.inOut',
        },
        0,
      )
      tl.to(
        inner,
        {
          x: -10,
          scale: 0.72,
          filter: 'blur(3px)',
          duration: 0.34,
          ease: 'power2.in',
        },
        0,
      )
    }
  }, [is12Hour, reducedMotion])

  const handleToggleClockFormat = () => {
    const next12Hour = !is12Hour
    setIs12Hour(next12Hour)
    const nextInfo = formatConstantaClock(getSyncedNow(), next12Hour ? '12h' : '24h')
    const nextDigits = [
      Number(nextInfo.hours[0] ?? '0'),
      Number(nextInfo.hours[1] ?? '0'),
      Number(nextInfo.minutes[0] ?? '0'),
      Number(nextInfo.minutes[1] ?? '0'),
      Number(nextInfo.seconds[0] ?? '0'),
      Number(nextInfo.seconds[1] ?? '0'),
    ]
    spinAllReels(nextDigits)
  }

  const conditionLabel = getWeatherLabel(weather.weatherCode)
  const feelsLikeText = formatFeelsLikeText(weather.apparentTemperature, tempUnit)

  const moon = calculateMoonPhase(now)
  const moonDiscPath = buildMoonDiscPath(moon.phase, moon.illumination, 40, 40, 27)
  const ringRadius = 32
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringActiveLength = moon.illumination * ringCircumference

  const solar = calculateSolarArcState(now, weather.sunrise, weather.sunset)
  const weatherScene = resolveWeatherScene(weather.weatherCode, weather.temperature)
  const windBars = calculateWindBars(weather.windSpeed)
  const windLabel =
    weather.windSpeed !== null ? `Wind ${Math.round(weather.windSpeed)} km/h` : 'Wind —'
  const dateInfo = formatConstantaDate(now)

  const clockSlots = [
    { isColon: false, digit: Number(clockInfo.hours[0] ?? '0'), reelIndex: 0, key: 'h0' },
    { isColon: false, digit: Number(clockInfo.hours[1] ?? '0'), reelIndex: 1, key: 'h1' },
    { isColon: true, digit: 0, reelIndex: -1, key: 'c0' },
    { isColon: false, digit: Number(clockInfo.minutes[0] ?? '0'), reelIndex: 2, key: 'm0' },
    { isColon: false, digit: Number(clockInfo.minutes[1] ?? '0'), reelIndex: 3, key: 'm1' },
    { isColon: true, digit: 0, reelIndex: -1, key: 'c1' },
    { isColon: false, digit: Number(clockInfo.seconds[0] ?? '0'), reelIndex: 4, key: 's0' },
    { isColon: false, digit: Number(clockInfo.seconds[1] ?? '0'), reelIndex: 5, key: 's1' },
  ]

  return (
    <div
      ref={clusterRef}
      data-hero-weather
      className="optical-glass optical-glass-interactive overflow-hidden rounded-card"
    >
      <div className="relative z-10 grid grid-cols-2">
        {/* Top-left: Temperature & weather */}
        <div
          data-testid="constanta-temp-quadrant"
          data-weather-scene={weatherScene}
          className="relative flex min-h-[146px] flex-col justify-between overflow-hidden border-b border-r border-ink/15 p-4 sm:min-h-[164px] sm:p-5"
        >
          <WeatherBoxBackdrop
            scene={weatherScene}
            isDay={solar.isDay}
            reducedMotion={reducedMotion}
          />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <p className="font-sans text-xs text-muted">Temperature</p>
            <WeatherConditionIcon
              scene={weatherScene}
              isDay={solar.isDay}
              reducedMotion={reducedMotion}
            />
          </div>

          <div className="relative z-10 my-auto flex items-center justify-center py-2">
            <button
              type="button"
              data-testid="constanta-temp-toggle"
              onClick={handleToggleTempUnit}
              aria-label={
                tempDisplay.available
                  ? `Temperature: ${tempDisplay.isNegative ? '-' : ''}${tempDisplay.wholeDigits.join('')}.${tempDisplay.fractionDigits.join('')}°${tempUnit} (click to switch to ${tempUnit === 'C' ? 'Fahrenheit' : 'Celsius'})`
                  : `Temperature unavailable in °${tempUnit} (click to toggle unit)`
              }
              className="group flex cursor-pointer items-baseline justify-center font-display text-[clamp(1.35rem,6.4vw,1.85rem)] leading-none tabular-nums text-ink transition-opacity hover:opacity-90 sm:text-[clamp(1.85rem,3vw,2.45rem)]"
            >
              {tempDisplay.available ? (
                <>
                  <span className="sr-only">
                    {`${tempDisplay.isNegative ? '-' : ''}${tempDisplay.wholeDigits.join('')}.${tempDisplay.fractionDigits.join('')}°${tempUnit}`}
                  </span>
                  {tempDisplay.isNegative && (
                    <span aria-hidden="true" className="shrink-0">
                      −
                    </span>
                  )}
                  {tempDisplay.wholeDigits.map((digit, index) => (
                    <span
                      key={`whole-${index}`}
                      aria-hidden="true"
                      className="relative inline-block h-[1em] w-[0.58em] shrink-0 overflow-hidden font-display"
                    >
                      <span
                        data-odometer-roll={digit}
                        className="flex flex-col will-change-transform"
                      >
                        {DUAL_REEL_DIGITS.map((n, i) => (
                          <span
                            key={i}
                            className="flex h-[1em] items-center justify-center leading-none"
                          >
                            {n}
                          </span>
                        ))}
                      </span>
                    </span>
                  ))}
                  <span aria-hidden="true" className="shrink-0">
                    .
                  </span>
                  {tempDisplay.fractionDigits.map((digit, index) => (
                    <span
                      key={`frac-${index}`}
                      aria-hidden="true"
                      className="relative inline-block h-[1em] w-[0.58em] shrink-0 overflow-hidden font-display"
                    >
                      <span
                        data-odometer-roll={digit}
                        className="flex flex-col will-change-transform"
                      >
                        {DUAL_REEL_DIGITS.map((n, i) => (
                          <span
                            key={i}
                            className="flex h-[1em] items-center justify-center leading-none"
                          >
                            {n}
                          </span>
                        ))}
                      </span>
                    </span>
                  ))}
                  <span
                    ref={tempUnitRef}
                    data-testid="constanta-temp-unit"
                    aria-hidden="true"
                    className="ml-0.5 inline-block shrink-0 will-change-transform"
                  >
                    °{tempUnit}
                  </span>
                </>
              ) : (
                <span>--.-°{tempUnit}</span>
              )}
            </button>
          </div>

          <div className="relative z-10 flex items-baseline justify-between gap-2">
            <p className="truncate font-sans text-xs font-medium text-ink sm:text-sm">
              {conditionLabel}
            </p>
            <p
              ref={feelsLikeRef}
              data-testid="constanta-feels-like"
              className="shrink-0 font-sans text-[11px] tabular-nums text-muted will-change-transform sm:text-xs"
            >
              {feelsLikeText}
            </p>
          </div>
        </div>

        {/* Top-right: Moon phase */}
        <div className="flex min-h-[146px] flex-col justify-between border-b border-ink/15 p-4 sm:min-h-[164px] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-xs text-muted">Moon phase</p>
            <p className="font-sans text-xs tabular-nums text-muted">
              {moon.illuminationPercent}% lit
            </p>
          </div>

          <div className="my-auto flex items-center justify-center py-1">
            <svg
              viewBox="0 0 80 80"
              aria-hidden="true"
              className="h-12 w-12 shrink-0 sm:h-16 sm:w-16"
            >
              <defs>
                <clipPath id="moon-disc-clip">
                  <circle cx="40" cy="40" r="27" />
                </clipPath>
              </defs>
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="rgba(244, 244, 240, 0.14)"
                strokeWidth="1.2"
              />
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="#f4f4f0"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeDasharray={`${ringActiveLength} ${ringCircumference}`}
                transform="rotate(-90 40 40)"
              />
              <circle cx="40" cy="40" r="27" fill="#222226" />
              {moonDiscPath && <path d={moonDiscPath} fill="#f4f4f0" />}
              <g
                clipPath="url(#moon-disc-clip)"
                fill="#09090b"
                fillOpacity="0.08"
                stroke="#09090b"
                strokeOpacity="0.12"
                strokeWidth="0.8"
              >
                <circle cx="31" cy="31" r="5" />
                <circle cx="48" cy="45" r="6.5" />
                <circle cx="46" cy="27" r="3" />
                <circle cx="29" cy="47" r="3.5" />
              </g>
            </svg>
          </div>

          <div className="flex items-baseline justify-center">
            <p className="truncate text-center font-sans text-xs font-medium text-ink sm:text-sm">
              {moon.name}
            </p>
          </div>
        </div>

        {/* Bottom-left: Solar horizon arc (Sunrise & Sunset) */}
        <div className="flex min-h-[146px] flex-col justify-between border-r border-ink/15 p-4 sm:min-h-[164px] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-xs text-muted">
              {solar.isDay ? 'Daylight' : 'Night'}
            </span>
            <span className="truncate font-sans text-xs tabular-nums text-muted">
              {solar.countdownLabel}
            </span>
          </div>

          <div className="my-auto flex items-center justify-center py-1">
            <svg
              viewBox="0 0 180 58"
              aria-hidden="true"
              className="h-12 w-full max-w-[180px] overflow-visible"
            >
              {/* Sub-horizon night path */}
              <path
                d="M 158 38 A 68 14 0 0 1 22 38"
                fill="none"
                stroke="rgba(244, 244, 240, 0.14)"
                strokeWidth="1"
                strokeDasharray="2.5 3.5"
              />
              {/* Horizon line */}
              <line
                x1="10"
                y1="38"
                x2="170"
                y2="38"
                stroke="rgba(244, 244, 240, 0.22)"
                strokeWidth="1"
              />
              {/* Above-horizon full daylight path */}
              <path
                d="M 22 38 A 68 28 0 0 1 158 38"
                fill="none"
                stroke="rgba(244, 244, 240, 0.24)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              {/* Elapsed daylight arc during daytime */}
              {solar.isDay && solar.sunX !== null && solar.sunY !== null && (
                <path
                  d={`M 22 38 A 68 28 0 0 1 ${solar.sunX} ${solar.sunY}`}
                  fill="none"
                  stroke="#f4f4f0"
                  strokeOpacity="0.88"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              )}
              {/* Sunrise & sunset horizon anchor ticks */}
              <circle cx="22" cy="38" r="2" fill="rgba(244, 244, 240, 0.5)" />
              <circle cx="158" cy="38" r="2" fill="rgba(244, 244, 240, 0.5)" />

              {/* Current sun marker (above horizon by day, quietly below horizon by night) */}
              {solar.sunX !== null && solar.sunY !== null && (
                <g data-testid="daylight-marker">
                  <line
                    x1={solar.sunX}
                    y1={solar.sunY}
                    x2={solar.sunX}
                    y2="38"
                    stroke={
                      solar.isDay
                        ? 'rgba(215, 25, 33, 0.35)'
                        : 'rgba(244, 244, 240, 0.2)'
                    }
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={solar.sunX}
                    cy={solar.sunY}
                    r={solar.isDay ? 6.5 : 4.5}
                    fill={solar.isDay ? 'rgba(215, 25, 33, 0.26)' : 'rgba(244, 244, 240, 0.12)'}
                    stroke={solar.isDay ? '#d71921' : 'rgba(244, 244, 240, 0.45)'}
                    strokeWidth="1.1"
                  />
                  <circle
                    cx={solar.sunX}
                    cy={solar.sunY}
                    r={solar.isDay ? 2.6 : 1.8}
                    fill={solar.isDay ? '#f4f4f0' : 'rgba(244, 244, 240, 0.72)'}
                  />
                </g>
              )}
            </svg>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-sans text-[11px] text-muted">Rise</span>
              <span className="font-display text-xs tabular-nums text-ink sm:text-sm">
                {weather.sunrise ?? '—'}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5 text-right">
              <span className="font-sans text-[11px] text-muted">Set</span>
              <span className="font-display text-xs tabular-nums text-ink sm:text-sm">
                {weather.sunset ?? '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom-right: Constanța local time & wind */}
        <div className="flex min-h-[146px] flex-col justify-between p-4 sm:min-h-[164px] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-xs text-muted">Constanța</p>
            <p className="font-sans text-xs text-muted">RO</p>
          </div>

          <div className="my-auto flex flex-col items-center justify-center gap-2 py-1.5">
            <button
              type="button"
              data-testid="constanta-clock"
              onClick={handleToggleClockFormat}
              aria-label={`Constanța time: ${clockInfo.fullLabel} (${
                is12Hour ? '12-hour AM/PM' : '24-hour military'
              }, click to toggle format)`}
              className="group flex cursor-pointer items-baseline justify-center font-display text-[clamp(1.05rem,4.6vw,1.45rem)] leading-none tabular-nums text-ink transition-opacity hover:opacity-90 sm:text-[clamp(1.35rem,2.3vw,1.9rem)]"
            >
              <span className="sr-only">{clockInfo.fullLabel}</span>
              <div className="flex items-baseline">
                {clockSlots.map((slot) => {
                  if (slot.isColon) {
                    return (
                      <span
                        key={slot.key}
                        aria-hidden="true"
                        className="mx-0.5 shrink-0 select-none text-ink/70"
                      >
                        :
                      </span>
                    )
                  }
                  return (
                    <span
                      key={slot.key}
                      aria-hidden="true"
                      className="relative inline-block h-[1em] w-[0.58em] shrink-0 overflow-hidden font-display select-none"
                    >
                      <span
                        data-clock-reel={slot.reelIndex}
                        data-clock-digit={slot.digit}
                        className="flex flex-col will-change-transform"
                      >
                        {DUAL_REEL_DIGITS.map((n, i) => (
                          <span
                            key={i}
                            className="flex h-[1em] items-center justify-center leading-none"
                          >
                            {n}
                          </span>
                        ))}
                      </span>
                    </span>
                  )
                })}
              </div>
              <span
                ref={periodWrapRef}
                data-testid="constanta-clock-period"
                data-visible={is12Hour ? 'true' : 'false'}
                aria-hidden={!is12Hour}
                style={{ width: 0, marginLeft: 0, opacity: 0 }}
                className="inline-flex shrink-0 items-baseline overflow-hidden whitespace-nowrap font-display text-[11px] font-medium tracking-tight text-muted/90 select-none transition-colors group-hover:text-ink sm:text-xs"
              >
                <span
                  ref={periodInnerRef}
                  className="inline-block will-change-transform"
                >
                  {clockInfo.period}
                </span>
              </span>
            </button>

            <p
              data-testid="constanta-date"
              aria-label={`Constanța date: ${dateInfo.fullLabel}`}
              className="flex items-baseline gap-1.5 whitespace-nowrap leading-none"
            >
              <span className="font-sans text-[11px] text-muted sm:text-xs">
                {dateInfo.weekday}
              </span>
              <span aria-hidden="true" className="text-[11px] text-ink/30">
                ·
              </span>
              <span className="font-display text-xs tabular-nums text-ink/85 sm:text-sm">
                {dateInfo.formattedDate}
              </span>
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-xs tabular-nums text-muted">{windLabel}</p>
            <div aria-hidden="true" className="flex h-3 items-end gap-0.5">
              {windBars.map((bar, index) => (
                <span
                  key={index}
                  className={`w-[4px] rounded-[1px] transition-all duration-500 ease-out ${
                    bar.active ? 'bg-ink/75' : 'bg-ink/25'
                  }`}
                  style={{ height: `${bar.height}px` }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
