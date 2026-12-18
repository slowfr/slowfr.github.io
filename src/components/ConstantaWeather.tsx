import { useCallback, useEffect, useRef, useState } from 'react'
import { gsap } from '../lib/gsap'
import {
  buildMoonDiscPath,
  calculateMoonPhase,
  calculateSolarArcState,
  calculateWindBars,
  computeNetworkClockOrigin,
  computeReelSettleTarget,
  computeSnapReelStepPx,
  CONSTANTA_TIME_URL,
  CONSTANTA_WEATHER_URL,
  convertTemperature,
  EMPTY_WEATHER,
  extractClockDigits,
  FALLBACK_TIME_TRACE_URL,
  formatConstantaClock,
  formatConstantaDate,
  formatFeelsLikeText,
  formatTemperatureParts,
  getCanonicalReelPercent,
  getNextSecondTickDelayMs,
  getSyncedEpochMs,
  getWeatherLabel,
  ODOMETER_REEL_DIGITS,
  parseCloudflareTraceTimestamp,
  parseTimeNowResponse,
  parseWeatherResponse,
  REEL_CYCLE_SPAN_PERCENT,
  REEL_DIGITS_PER_CYCLE,
  REEL_STEP_PERCENT,
  resolveWeatherScene,
  type TemperatureUnit,
  type WeatherSnapshot,
} from '../utils/telemetry'
import {
  WeatherBoxBackdrop,
  WeatherConditionIcon,
} from './WeatherConditionVisuals'

import type { TelemetryClusterId } from '../utils/telemetryField'

const REFRESH_INTERVAL_MS = 15 * 60 * 1000
const TIME_RESYNC_INTERVAL_MS = 5 * 60 * 1000

interface ConstantaWeatherProps {
  introPhase?: 'loading' | 'morphing' | 'done'
  embedded?: boolean
  onTelemetryPulse?: (clusterId: TelemetryClusterId) => void
}

export function ConstantaWeather({
  introPhase = 'done',
  embedded = false,
  onTelemetryPulse,
}: ConstantaWeatherProps) {
  const clusterRef = useRef<HTMLDivElement>(null)
  const [weather, setWeather] = useState<WeatherSnapshot>(EMPTY_WEATHER)
  const [now, setNow] = useState<Date>(() => new Date())
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  const isLoadingSpin = introPhase !== 'done' && !reducedMotion

  const [is12Hour, setIs12Hour] = useState<boolean>(false)
  const [tempUnit, setTempUnit] = useState<TemperatureUnit>('C')
  const prevClockDigitsRef = useRef<number[]>([])
  const prevMinuteKeyRef = useRef<string | null>(null)
  const prevTempPulseKeyRef = useRef<string | null>(null)
  const hasMountedRef = useRef<boolean>(false)
  const wasTempLoadingSpinRef = useRef<boolean>(isLoadingSpin)
  const wasClockLoadingSpinRef = useRef<boolean>(isLoadingSpin)
  const periodWrapRef = useRef<HTMLSpanElement>(null)
  const periodInnerRef = useRef<HTMLSpanElement>(null)
  const periodMountedRef = useRef<boolean>(false)
  const periodTimelineRef = useRef<gsap.core.Timeline | null>(null)
  const tempUnitRef = useRef<HTMLSpanElement>(null)
  const tempBtnRef = useRef<HTMLButtonElement>(null)
  const clockBtnRef = useRef<HTMLButtonElement>(null)
  const feelsLikeRef = useRef<HTMLParagraphElement>(null)
  const tempUnitMountedRef = useRef<boolean>(false)
  const clockOriginRef = useRef<number | null>(null)

  useEffect(() => {
    const syncReelSteps = () => {
      for (const btn of [tempBtnRef.current, clockBtnRef.current]) {
        if (!btn) continue
        const fontSizePx = Number.parseFloat(window.getComputedStyle(btn).fontSize)
        const stepPx = computeSnapReelStepPx(fontSizePx)
        btn.style.setProperty('--reel-step', `${stepPx}px`)
      }
    }

    syncReelSteps()
    void document.fonts.ready.then(syncReelSteps)

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && clusterRef.current) {
      ro = new ResizeObserver(syncReelSteps)
      ro.observe(clusterRef.current)
    }
    window.addEventListener('resize', syncReelSteps)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', syncReelSteps)
    }
  }, [])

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

  const startInfiniteSpin = useCallback((reels: HTMLElement[]) => {
    reels.forEach((reel, index) => {
      const tween = gsap.fromTo(
        reel,
        { y: 0, yPercent: 0 },
        {
          y: 0,
          yPercent: -REEL_CYCLE_SPAN_PERCENT,
          duration: 0.36 + (index % 3) * 0.04,
          ease: 'none',
          repeat: -1,
          overwrite: true,
        },
      )
      tween.totalTime(index * 0.08)
    })
  }, [])

  const settleReelsToDigits = useCallback(
    (reels: HTMLElement[], digits: number[], fromZero: boolean) => {
      reels.forEach((reel, index) => {
        const digit = digits[index] ?? 0
        const canonicalPercent = getCanonicalReelPercent(digit)
        if (reducedMotion) {
          gsap.killTweensOf(reel)
          gsap.set(reel, { y: 0, yPercent: canonicalPercent })
          return
        }

        const rawCurrent = fromZero
          ? 0
          : Number(gsap.getProperty(reel, 'yPercent')) || 0
        const extraCycles = 1 + Math.floor(index / 3)
        const { fromYPercent, targetYPercent } = computeReelSettleTarget(
          rawCurrent,
          digit,
          extraCycles,
        )

        gsap.fromTo(
          reel,
          { y: 0, yPercent: fromYPercent },
          {
            y: 0,
            yPercent: targetYPercent,
            delay: fromZero ? index * 0.035 : 0,
            duration: fromZero ? 0.55 : 0.62 + index * 0.075,
            ease: fromZero ? 'power2.out' : 'power3.out',
            overwrite: true,
            onComplete: () => {
              gsap.set(reel, { yPercent: canonicalPercent })
            },
          },
        )
      })
    },
    [reducedMotion],
  )

  const animateTempMeta = useCallback(() => {
    if (reducedMotion) return
    const unitEl = tempUnitRef.current
    const feelsEl = feelsLikeRef.current
    if (unitEl) {
      gsap.fromTo(
        unitEl,
        { opacity: 0.45 },
        { opacity: 1, duration: 0.28, ease: 'power2.out', overwrite: true },
      )
    }
    if (feelsEl) {
      gsap.fromTo(
        feelsEl,
        { opacity: 0.45 },
        { opacity: 1, duration: 0.28, ease: 'power2.out', overwrite: true },
      )
    }
  }, [reducedMotion])

  useEffect(() => {
    const wasLoading = wasTempLoadingSpinRef.current
    wasTempLoadingSpinRef.current = isLoadingSpin

    if (!tempDisplay.available) return
    const card = clusterRef.current
    if (!card) return
    const reels = Array.from(
      card.querySelectorAll<HTMLElement>('[data-odometer-roll]'),
    )
    if (reels.length === 0) return

    if (isLoadingSpin) {
      startInfiniteSpin(reels)
      return
    }

    const digits = reels.map((reel) => Number(reel.dataset.odometerRoll ?? '0'))
    settleReelsToDigits(reels, digits, !wasLoading)
    if (wasLoading) {
      animateTempMeta()
    }
  }, [
    activeTemperature,
    tempUnit,
    reducedMotion,
    tempDisplay.available,
    isLoadingSpin,
    startInfiniteSpin,
    settleReelsToDigits,
    animateTempMeta,
  ])

  useEffect(() => {
    if (!tempUnitMountedRef.current) {
      tempUnitMountedRef.current = true
      return
    }
    animateTempMeta()
  }, [tempUnit, animateTempMeta])

  const handleToggleTempUnit = () => {
    setTempUnit((prev) => (prev === 'C' ? 'F' : 'C'))
  }

  const clockInfo = formatConstantaClock(now, is12Hour ? '12h' : '24h')

  // Restrained micro-pulse on minute rollover or temperature toggle/update after intro completes
  useEffect(() => {
    const minuteKey = `${clockInfo.hours}:${clockInfo.minutes}`
    if (introPhase !== 'done' || reducedMotion) {
      prevMinuteKeyRef.current = minuteKey
      return
    }
    if (prevMinuteKeyRef.current !== null && prevMinuteKeyRef.current !== minuteKey) {
      onTelemetryPulse?.('clock')
    }
    prevMinuteKeyRef.current = minuteKey
  }, [clockInfo.hours, clockInfo.minutes, introPhase, reducedMotion, onTelemetryPulse])

  useEffect(() => {
    const key =
      weather.temperature !== null ? `${weather.temperature}:${tempUnit}` : null
    if (introPhase !== 'done' || reducedMotion || key === null) {
      if (key !== null) prevTempPulseKeyRef.current = key
      return
    }
    if (prevTempPulseKeyRef.current !== null && prevTempPulseKeyRef.current !== key) {
      onTelemetryPulse?.('weather-temp')
    }
    prevTempPulseKeyRef.current = key
  }, [weather.temperature, tempUnit, introPhase, reducedMotion, onTelemetryPulse])

  const spinAllReels = useCallback(
    (targetDigits: number[], fromZero = true) => {
      const card = clusterRef.current
      if (!card) return
      const reels = Array.from(
        card.querySelectorAll<HTMLElement>('[data-clock-reel]'),
      )
      if (reels.length === 0) return

      settleReelsToDigits(reels, targetDigits, fromZero)
      prevClockDigitsRef.current = [...targetDigits]
    },
    [settleReelsToDigits],
  )

  useEffect(() => {
    const card = clusterRef.current
    if (card) {
      const reels = Array.from(
        card.querySelectorAll<HTMLElement>('[data-clock-reel]'),
      )
      if (isLoadingSpin) {
        startInfiniteSpin(reels)
      } else {
        const initialDigits = extractClockDigits(
          clockInfo.hours,
          clockInfo.minutes,
          clockInfo.seconds,
        )
        spinAllReels(initialDigits, true)
      }
    }
    hasMountedRef.current = true
    return () => {
      hasMountedRef.current = false
      if (card) {
        gsap.killTweensOf(card.querySelectorAll('[data-clock-reel], [data-odometer-roll]'))
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Decelerate continuously spinning clock reels onto live time when intro completes
  useEffect(() => {
    const wasLoading = wasClockLoadingSpinRef.current
    wasClockLoadingSpinRef.current = isLoadingSpin
    if (wasLoading === isLoadingSpin) return

    const card = clusterRef.current
    if (!card) return
    const reels = Array.from(
      card.querySelectorAll<HTMLElement>('[data-clock-reel]'),
    )
    if (reels.length === 0) return

    if (isLoadingSpin) {
      startInfiniteSpin(reels)
      return
    }

    const latestInfo = formatConstantaClock(getSyncedNow(), is12Hour ? '12h' : '24h')
    spinAllReels(
      extractClockDigits(latestInfo.hours, latestInfo.minutes, latestInfo.seconds),
      false,
    )
  }, [isLoadingSpin, is12Hour, getSyncedNow, startInfiniteSpin, spinAllReels])

  useEffect(() => {
    if (!hasMountedRef.current || isLoadingSpin) return
    const card = clusterRef.current
    if (!card) return
    const reels = Array.from(
      card.querySelectorAll<HTMLElement>('[data-clock-reel]'),
    )
    if (reels.length === 0) return

    const targetDigits = extractClockDigits(
      clockInfo.hours,
      clockInfo.minutes,
      clockInfo.seconds,
    )

    const prev = prevClockDigitsRef.current
    reels.forEach((reel, index) => {
      const nextDigit = targetDigits[index] ?? 0
      const prevDigit = prev[index] ?? nextDigit

      if (reducedMotion) {
        gsap.set(reel, { y: 0, yPercent: getCanonicalReelPercent(nextDigit) })
        return
      }

      if (nextDigit === prevDigit) {
        // Leave active settle/click odometer sweeps undisturbed across second ticks
        if (gsap.isTweening(reel)) return
        gsap.set(reel, { y: 0, yPercent: getCanonicalReelPercent(nextDigit) })
        return
      }

      if (gsap.isTweening(reel)) {
        const currentY = Number(gsap.getProperty(reel, 'yPercent')) || 0
        const { fromYPercent, targetYPercent } = computeReelSettleTarget(
          currentY,
          nextDigit,
          0,
        )
        gsap.fromTo(
          reel,
          { y: 0, yPercent: fromYPercent },
          {
            y: 0,
            yPercent: targetYPercent,
            duration: 0.32,
            ease: 'power2.out',
            overwrite: true,
            onComplete: () => {
              gsap.set(reel, { yPercent: getCanonicalReelPercent(nextDigit) })
            },
          },
        )
        return
      }

      const fromPercent = getCanonicalReelPercent(prevDigit)
      const targetPercent =
        nextDigit < prevDigit
          ? -(nextDigit + REEL_DIGITS_PER_CYCLE) * REEL_STEP_PERCENT
          : getCanonicalReelPercent(nextDigit)

      gsap.fromTo(
        reel,
        { y: 0, yPercent: fromPercent },
        {
          y: 0,
          yPercent: targetPercent,
          duration: 0.32,
          ease: 'power2.out',
          overwrite: true,
          onComplete: () => {
            if (nextDigit < prevDigit) {
              gsap.set(reel, { yPercent: getCanonicalReelPercent(nextDigit) })
            }
          },
        },
      )
    })

    prevClockDigitsRef.current = targetDigits
  }, [clockInfo.hours, clockInfo.minutes, clockInfo.seconds, reducedMotion, isLoadingSpin])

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
    spinAllReels(
      extractClockDigits(nextInfo.hours, nextInfo.minutes, nextInfo.seconds),
    )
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
      className={
        embedded
          ? 'relative w-full'
          : 'editorial-plate editorial-plate-interactive overflow-hidden rounded-[4px]'
      }
    >
      <div
        className={`relative z-10 grid grid-cols-2 ${
          embedded ? 'gap-x-5 gap-y-4 sm:gap-x-8 sm:gap-y-5' : ''
        }`}
      >
        {/* Top-left: Temperature & weather */}
        <div
          data-telemetry-cluster="weather-temp"
          data-testid="constanta-temp-quadrant"
          data-weather-scene={weatherScene}
          className={`relative flex flex-col justify-between overflow-hidden ${
            embedded
              ? 'min-h-[108px] py-0.5 sm:min-h-[116px]'
              : 'min-h-[136px] border-b border-r border-ink/10 p-4 sm:min-h-[146px]'
          }`}
        >
          <div
            className={
              embedded
                ? 'pointer-events-none absolute inset-0 [mask-image:radial-gradient(54%_52%_at_50%_50%,black_0%,transparent_72%)]'
                : 'contents'
            }
          >
            <WeatherBoxBackdrop
              scene={weatherScene}
              isDay={solar.isDay}
              reducedMotion={reducedMotion}
            />
          </div>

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
              ref={tempBtnRef}
              type="button"
              data-testid="constanta-temp-toggle"
              onClick={handleToggleTempUnit}
              aria-label={
                tempDisplay.available
                  ? `Temperature: ${tempDisplay.isNegative ? '-' : ''}${tempDisplay.wholeDigits.join('')}.${tempDisplay.fractionDigits.join('')}°${tempUnit} (click to switch to ${tempUnit === 'C' ? 'Fahrenheit' : 'Celsius'})`
                  : `Temperature unavailable in °${tempUnit} (click to toggle unit)`
              }
              className="group flex cursor-pointer items-center justify-center font-display text-[clamp(1.35rem,6.4vw,1.85rem)] leading-none tabular-nums text-ink transition-opacity hover:opacity-90 sm:text-[clamp(1.85rem,3vw,2.45rem)]"
            >
              {tempDisplay.available ? (
                <>
                  <span className="sr-only">
                    {`${tempDisplay.isNegative ? '-' : ''}${tempDisplay.wholeDigits.join('')}.${tempDisplay.fractionDigits.join('')}°${tempUnit}`}
                  </span>
                  {tempDisplay.isNegative && (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-[var(--reel-step,1em)] shrink-0 items-center leading-none"
                    >
                      −
                    </span>
                  )}
                  {tempDisplay.wholeDigits.map((digit, index) => (
                    <span
                      key={`whole-${index}`}
                      aria-hidden="true"
                      className="relative inline-block h-[var(--reel-step,1em)] w-[0.58em] shrink-0 overflow-hidden font-display"
                    >
                      <span
                        data-odometer-roll={digit}
                        className="flex flex-col will-change-transform"
                      >
                        {ODOMETER_REEL_DIGITS.map((n, i) => (
                          <span
                            key={i}
                            className="flex h-[var(--reel-step,1em)] shrink-0 items-center justify-center leading-none"
                          >
                            {n}
                          </span>
                        ))}
                      </span>
                    </span>
                  ))}
                  <span
                    aria-hidden="true"
                    className="inline-flex h-[var(--reel-step,1em)] shrink-0 items-center leading-none"
                  >
                    .
                  </span>
                  {tempDisplay.fractionDigits.map((digit, index) => (
                    <span
                      key={`frac-${index}`}
                      aria-hidden="true"
                      className="relative inline-block h-[var(--reel-step,1em)] w-[0.58em] shrink-0 overflow-hidden font-display"
                    >
                      <span
                        data-odometer-roll={digit}
                        className="flex flex-col will-change-transform"
                      >
                        {ODOMETER_REEL_DIGITS.map((n, i) => (
                          <span
                            key={i}
                            className="flex h-[var(--reel-step,1em)] shrink-0 items-center justify-center leading-none"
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
                    className="ml-0.5 inline-flex h-[var(--reel-step,1em)] shrink-0 items-center leading-none"
                  >
                    °{tempUnit}
                  </span>
                </>
              ) : (
                <span className="inline-flex h-[var(--reel-step,1em)] items-center leading-none">
                  --.-°{tempUnit}
                </span>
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
        <div
          data-telemetry-cluster="weather-moon"
          className={`flex flex-col justify-between ${
            embedded
              ? 'min-h-[108px] py-0.5 sm:min-h-[116px]'
              : 'min-h-[136px] border-b border-ink/10 p-4 sm:min-h-[146px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-xs text-muted">Moon phase</p>
            <p className="font-sans text-xs tabular-nums text-ink/75">
              {moon.illuminationPercent}% lit
            </p>
          </div>

          <div className="my-auto flex items-center justify-center py-0.5">
            <svg
              viewBox="0 0 80 80"
              aria-hidden="true"
              className="h-11 w-11 shrink-0 sm:h-14 sm:w-14"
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
        <div
          data-telemetry-cluster="weather-solar"
          className={`flex flex-col justify-between ${
            embedded
              ? 'min-h-[108px] py-0.5 sm:min-h-[116px]'
              : 'min-h-[136px] border-r border-ink/10 p-4 sm:min-h-[146px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-xs text-muted">
              {solar.isDay ? 'Daylight' : 'Night'}
            </span>
            <span className="truncate font-sans text-xs tabular-nums text-ink/75">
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
        <div
          data-telemetry-cluster="clock"
          className={`flex flex-col justify-between ${
            embedded
              ? 'min-h-[108px] py-0.5 sm:min-h-[116px]'
              : 'min-h-[136px] p-4 sm:min-h-[146px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-xs text-muted">Constanța</p>
            <p className="font-sans text-xs font-medium tracking-[0.06em] text-accent">RO</p>
          </div>

          <div className="my-auto flex flex-col items-center justify-center gap-2 py-1.5">
            <button
              ref={clockBtnRef}
              type="button"
              data-testid="constanta-clock"
              onClick={handleToggleClockFormat}
              aria-label={`${clockInfo.fullLabel}, Constanța time (${
                is12Hour ? '12-hour AM/PM' : '24-hour military'
              }, click to toggle format)`}
              className="group flex cursor-pointer items-center justify-center font-display text-[clamp(1.05rem,4.6vw,1.45rem)] leading-none tabular-nums text-ink transition-opacity hover:opacity-90 sm:text-[clamp(1.35rem,2.3vw,1.9rem)]"
            >
              <span className="sr-only">{clockInfo.fullLabel}</span>
              <div className="flex items-center">
                {clockSlots.map((slot) => {
                  if (slot.isColon) {
                    return (
                      <span
                        key={slot.key}
                        aria-hidden="true"
                        className="mx-0.5 inline-flex h-[var(--reel-step,1em)] shrink-0 items-center leading-none select-none text-ink/70"
                      >
                        :
                      </span>
                    )
                  }
                  return (
                    <span
                      key={slot.key}
                      aria-hidden="true"
                      className="relative inline-block h-[var(--reel-step,1em)] w-[0.58em] shrink-0 overflow-hidden font-display select-none"
                    >
                      <span
                        data-clock-reel={slot.reelIndex}
                        data-clock-digit={slot.digit}
                        className="flex flex-col will-change-transform"
                      >
                        {ODOMETER_REEL_DIGITS.map((n, i) => (
                          <span
                            key={i}
                            className="flex h-[var(--reel-step,1em)] shrink-0 items-center justify-center leading-none"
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
                className="inline-flex shrink-0 self-end pb-[0.2em] items-baseline overflow-hidden whitespace-nowrap font-display text-[11px] font-medium tracking-[0.01em] text-muted/90 select-none transition-colors group-hover:text-ink sm:text-xs"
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
              <span aria-hidden="true" className="text-[11px] text-accent/80">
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
