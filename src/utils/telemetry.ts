export const CONSTANTA_WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=44.1807&longitude=28.6343&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&daily=sunrise,sunset&timezone=Europe%2FBucharest'

export const CONSTANTA_TIME_URL =
  'https://time.now/developer/api/timezone/Europe/Bucharest'

export const FALLBACK_TIME_TRACE_URL = 'https://cloudflare.com/cdn-cgi/trace'

export const CONSTANTA_TIMEZONE = 'Europe/Bucharest'

export function parseTimeNowResponse(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') return null
  const record = payload as {
    utc_datetime?: unknown
    datetime?: unknown
    unixtime?: unknown
  }

  if (typeof record.utc_datetime === 'string') {
    const parsed = Date.parse(record.utc_datetime)
    if (Number.isFinite(parsed)) return parsed
  }

  if (typeof record.datetime === 'string') {
    const parsed = Date.parse(record.datetime)
    if (Number.isFinite(parsed)) return parsed
  }

  if (typeof record.unixtime === 'number' && Number.isFinite(record.unixtime)) {
    return record.unixtime * 1000
  }

  return null
}

export function parseCloudflareTraceTimestamp(text: string): number | null {
  const match = text.match(/(?:^|\n)ts=([0-9]+(?:\.[0-9]+)?)/)
  if (!match) return null
  const seconds = Number(match[1])
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return Math.round(seconds * 1000)
}

export function computeNetworkClockOrigin(
  serverUtcMs: number,
  requestStartPerfMs: number,
  responseEndPerfMs: number,
): number {
  const rawRtt = Math.max(0, responseEndPerfMs - requestStartPerfMs)
  const clampedRtt = Math.min(rawRtt, 5000)
  return serverUtcMs + clampedRtt / 2 - responseEndPerfMs
}

export function getSyncedEpochMs(
  clockOriginMs: number | null,
  perfNowMs: number,
  fallbackDateNowMs: number,
): number {
  if (clockOriginMs !== null && Number.isFinite(clockOriginMs)) {
    return Math.round(clockOriginMs + perfNowMs)
  }
  return fallbackDateNowMs
}

export function getNextSecondTickDelayMs(epochMs: number): number {
  const remainder = ((epochMs % 1000) + 1000) % 1000
  return 1000 - remainder + 15
}

export interface WeatherSnapshot {
  temperature: number | null
  apparentTemperature: number | null
  weatherCode: number | null
  windSpeed: number | null
  sunrise: string | null
  sunset: string | null
}

export const EMPTY_WEATHER: WeatherSnapshot = {
  temperature: null,
  apparentTemperature: null,
  weatherCode: null,
  windSpeed: null,
  sunrise: null,
  sunset: null,
}

export function toFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function extractLocalHHmm(isoValue: unknown): string | null {
  if (typeof isoValue !== 'string') return null
  const match = isoValue.match(/T(\d{2}:\d{2})/)
  return match ? match[1] : null
}

export function parseWeatherResponse(payload: unknown): WeatherSnapshot {
  if (!payload || typeof payload !== 'object') {
    return EMPTY_WEATHER
  }

  const record = payload as {
    current?: Record<string, unknown>
    daily?: {
      sunrise?: unknown[]
      sunset?: unknown[]
    }
  }

  const current = record.current
  const daily = record.daily

  return {
    temperature: toFiniteNumber(current?.temperature_2m),
    apparentTemperature: toFiniteNumber(current?.apparent_temperature),
    weatherCode: toFiniteNumber(current?.weather_code),
    windSpeed: toFiniteNumber(current?.wind_speed_10m),
    sunrise: extractLocalHHmm(daily?.sunrise?.[0]),
    sunset: extractLocalHHmm(daily?.sunset?.[0]),
  }
}

export function getWeatherLabel(code: number | null): string {
  if (code === null) return '—'
  if (code === 0) return 'Clear'
  if (code === 1 || code === 2) return 'Partly cloudy'
  if (code === 3) return 'Overcast'
  if (code >= 4 && code <= 48) return 'Fog'
  if (code >= 49 && code <= 57) return 'Drizzle'
  if (code >= 58 && code <= 67) return 'Rain'
  if (code >= 68 && code <= 77) return 'Snow'
  if (code >= 78 && code <= 82) return 'Showers'
  if (code >= 83 && code <= 86) return 'Snow showers'
  if (code >= 87 && code <= 99) return 'Thunderstorm'
  return '—'
}

export type WeatherSceneKind =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunderstorm'
  | 'unknown'

export function resolveWeatherScene(
  code: number | null,
  temperatureCelsius: number | null = null,
): WeatherSceneKind {
  if (code !== null && Number.isFinite(code)) {
    if (code === 0) return 'clear'
    if (code === 1 || code === 2) return 'partly-cloudy'
    if (code === 3) return 'cloudy'
    if (code >= 4 && code <= 48) return 'fog'
    if (code >= 49 && code <= 57) return 'drizzle'
    if ((code >= 58 && code <= 67) || (code >= 78 && code <= 82)) return 'rain'
    if ((code >= 68 && code <= 77) || (code >= 83 && code <= 86)) return 'snow'
    if (code >= 87 && code <= 99) return 'thunderstorm'
  }

  if (temperatureCelsius !== null && Number.isFinite(temperatureCelsius)) {
    if (temperatureCelsius <= 0) return 'snow'
    if (temperatureCelsius <= 10) return 'cloudy'
    if (temperatureCelsius <= 20) return 'partly-cloudy'
    return 'clear'
  }

  return 'unknown'
}

export type TemperatureUnit = 'C' | 'F'

export function convertTemperature(
  celsius: number | null,
  unit: TemperatureUnit,
): number | null {
  if (celsius === null || !Number.isFinite(celsius)) return null
  if (unit === 'F') {
    return (celsius * 9) / 5 + 32
  }
  return celsius
}

export function formatFeelsLikeText(
  apparentCelsius: number | null,
  unit: TemperatureUnit,
): string {
  const converted = convertTemperature(apparentCelsius, unit)
  if (converted === null) return 'Feels —'
  return `Feels ${formatSignedValue(converted)}°${unit}`
}

export interface TemperatureDisplay {
  available: boolean
  isNegative: boolean
  wholeDigits: number[]
  fractionDigits: number[]
}

export function formatTemperatureParts(temperature: number | null): TemperatureDisplay {
  if (temperature === null || !Number.isFinite(temperature)) {
    return {
      available: false,
      isNegative: false,
      wholeDigits: [],
      fractionDigits: [],
    }
  }

  const fixed = temperature.toFixed(1)
  const isNegative = fixed.startsWith('-')
  const unsigned = isNegative ? fixed.slice(1) : fixed
  const [wholePart = '0', fractionPart = '0'] = unsigned.split('.')

  return {
    available: true,
    isNegative,
    wholeDigits: wholePart.split('').map((d) => Number(d)),
    fractionDigits: fractionPart.split('').map((d) => Number(d)),
  }
}

export function formatSignedValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const rounded = Math.round(value)
  if (rounded < 0) return `−${Math.abs(rounded)}`
  return `${rounded}`
}

export interface MoonState {
  phase: number
  illumination: number
  illuminationPercent: number
  name: string
}

export function calculateMoonPhase(date: Date): MoonState {
  const julianDate = date.getTime() / 86_400_000 + 2_440_587.5
  const phase = (((julianDate - 2_451_550.1) / 29.530588853) % 1 + 1) % 1
  const illumination = (1 - Math.cos(phase * Math.PI * 2)) / 2
  const illuminationPercent = Math.round(illumination * 100)

  let name: string
  if (phase < 0.03 || phase >= 0.97) {
    name = 'New moon'
  } else if (phase < 0.22) {
    name = 'Waxing crescent'
  } else if (phase < 0.28) {
    name = 'First quarter'
  } else if (phase < 0.47) {
    name = 'Waxing gibbous'
  } else if (phase < 0.53) {
    name = 'Full moon'
  } else if (phase < 0.72) {
    name = 'Waning gibbous'
  } else if (phase < 0.78) {
    name = 'Last quarter'
  } else {
    name = 'Waning crescent'
  }

  return {
    phase,
    illumination,
    illuminationPercent,
    name,
  }
}

export function buildMoonDiscPath(
  phase: number,
  illumination: number,
  cx: number,
  cy: number,
  radius: number,
): string | null {
  if (illumination < 0.001) return null
  if (illumination > 0.999) {
    return [
      `M ${cx} ${cy - radius}`,
      `A ${radius} ${radius} 0 1 1 ${cx} ${cy + radius}`,
      `A ${radius} ${radius} 0 1 1 ${cx} ${cy - radius}`,
      'Z',
    ].join(' ')
  }

  const cosine = Math.cos(phase * Math.PI * 2)
  const waxing = phase < 0.5
  const outerSweep = waxing ? 1 : 0
  const terminatorSweep = waxing ? Number(cosine < 0) : Number(cosine > 0)
  const terminatorRadius = Math.max(0.01, Math.abs(cosine) * radius)

  return [
    `M ${cx} ${cy - radius}`,
    `A ${radius} ${radius} 0 0 ${outerSweep} ${cx} ${cy + radius}`,
    `A ${terminatorRadius} ${radius} 0 0 ${terminatorSweep} ${cx} ${cy - radius}`,
    'Z',
  ].join(' ')
}

export function parseHHmmMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null
  const match = hhmm.match(/^(\d{2}):(\d{2})$/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

export function getConstantaMinutesOfDay(date: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CONSTANTA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '0'
  const minutePart = parts.find((p) => p.type === 'minute')?.value ?? '0'
  return Number(hourPart) * 60 + Number(minutePart)
}

export type ClockFormat = '24h' | '12h'

export interface ConstantaClockState {
  formattedTime: string
  hours: string
  minutes: string
  seconds: string
  period: 'am' | 'pm'
  is12Hour: boolean
  fullLabel: string
}

export function formatConstantaClock(
  date: Date,
  format: ClockFormat = '24h',
): ConstantaClockState {
  const parts24 = new Intl.DateTimeFormat('en-GB', {
    timeZone: CONSTANTA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const h24 = Number(parts24.find((p) => p.type === 'hour')?.value ?? '0')
  const m = parts24.find((p) => p.type === 'minute')?.value ?? '00'
  const s = parts24.find((p) => p.type === 'second')?.value ?? '00'
  const period: 'am' | 'pm' = h24 >= 12 ? 'pm' : 'am'

  if (format === '12h') {
    const h12Num = h24 % 12 || 12
    const h12 = String(h12Num).padStart(2, '0')
    const formattedTime = `${h12}:${m}:${s}`
    return {
      formattedTime,
      hours: h12,
      minutes: m,
      seconds: s,
      period,
      is12Hour: true,
      fullLabel: `${formattedTime} ${period}`,
    }
  }

  const h24Str = String(h24).padStart(2, '0')
  const formattedTime = `${h24Str}:${m}:${s}`
  return {
    formattedTime,
    hours: h24Str,
    minutes: m,
    seconds: s,
    period,
    is12Hour: false,
    fullLabel: formattedTime,
  }
}

export interface ConstantaDateState {
  weekday: string
  day: string
  month: string
  year: string
  formattedDate: string
  fullLabel: string
}

export function formatConstantaDate(date: Date): ConstantaDateState {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CONSTANTA_TIMEZONE,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).formatToParts(date)

  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '—'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  const month = parts.find((p) => p.type === 'month')?.value ?? 'Jan'
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const formattedDate = `${day} ${month} ${year}`

  return {
    weekday,
    day,
    month,
    year,
    formattedDate,
    fullLabel: `${weekday} · ${formattedDate}`,
  }
}

export interface DaylightState {
  isDay: boolean
  progress: number | null
}

export function calculateDaylightState(
  date: Date,
  sunrise: string | null,
  sunset: string | null,
): DaylightState {
  const start = parseHHmmMinutes(sunrise)
  const end = parseHHmmMinutes(sunset)
  if (start === null || end === null || end <= start) {
    return { isDay: false, progress: null }
  }

  const current = getConstantaMinutesOfDay(date)
  if (current >= start && current < end) {
    return {
      isDay: true,
      progress: (current - start) / (end - start),
    }
  }

  return { isDay: false, progress: null }
}

export interface SolarArcState {
  isDay: boolean
  arcProgress: number | null
  countdownLabel: string
  sunX: number | null
  sunY: number | null
}

export function formatMinutesCompact(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function calculateSolarArcState(
  date: Date,
  sunrise: string | null,
  sunset: string | null,
): SolarArcState {
  const start = parseHHmmMinutes(sunrise)
  const end = parseHHmmMinutes(sunset)
  if (start === null || end === null || end <= start) {
    return {
      isDay: false,
      arcProgress: null,
      countdownLabel: '—',
      sunX: null,
      sunY: null,
    }
  }

  const cx = 90
  const horizonY = 38
  const rx = 68
  const ryDay = 28
  const ryNight = 14
  const current = getConstantaMinutesOfDay(date)

  if (current >= start && current < end) {
    const progress = (current - start) / (end - start)
    const theta = Math.PI * (1 - progress)
    return {
      isDay: true,
      arcProgress: progress,
      countdownLabel: `Sets in ${formatMinutesCompact(end - current)}`,
      sunX: Number((cx + rx * Math.cos(theta)).toFixed(2)),
      sunY: Number((horizonY - ryDay * Math.sin(theta)).toFixed(2)),
    }
  }

  const nightDuration = 1440 - end + start
  const elapsedNight = current >= end ? current - end : 1440 - end + current
  const nightProgress = Math.min(1, Math.max(0, elapsedNight / Math.max(1, nightDuration)))
  const theta = Math.PI * nightProgress
  const minsUntilSunrise = current < start ? start - current : 1440 - current + start

  return {
    isDay: false,
    arcProgress: nightProgress,
    countdownLabel: `Rises in ${formatMinutesCompact(minsUntilSunrise)}`,
    sunX: Number((cx + rx * Math.cos(theta)).toFixed(2)),
    sunY: Number((horizonY + ryNight * Math.sin(theta)).toFixed(2)),
  }
}

export const WIND_BASE_HEIGHTS = [4, 6, 8, 10, 8, 6] as const

export interface WindBarState {
  height: number
  active: boolean
}

export function calculateWindBars(windSpeed: number | null): WindBarState[] {
  if (windSpeed === null || !Number.isFinite(windSpeed)) {
    return WIND_BASE_HEIGHTS.map(() => ({ height: 3, active: false }))
  }

  const windLevel = Math.min(1, Math.max(0, windSpeed / 45))
  const activeCount = Math.round(windLevel * WIND_BASE_HEIGHTS.length)

  return WIND_BASE_HEIGHTS.map((baseHeight, index) => ({
    height: baseHeight * (0.45 + windLevel * 0.55),
    active: index < activeCount,
  }))
}

export function extractClockDigits(
  hours: string,
  minutes: string,
  seconds: string,
): number[] {
  return [
    Number(hours[0] ?? '0'),
    Number(hours[1] ?? '0'),
    Number(minutes[0] ?? '0'),
    Number(minutes[1] ?? '0'),
    Number(seconds[0] ?? '0'),
    Number(seconds[1] ?? '0'),
  ]
}

export function shouldReplayTelemetryOnIntroDone(
  prevPhase: string,
  nextPhase: string,
): boolean {
  return prevPhase !== 'done' && nextPhase === 'done'
}

export const REEL_CYCLE_COUNT = 4
export const REEL_DIGITS_PER_CYCLE = 10
export const REEL_STEP_PERCENT =
  100 / (REEL_CYCLE_COUNT * REEL_DIGITS_PER_CYCLE)
export const REEL_CYCLE_SPAN_PERCENT =
  REEL_DIGITS_PER_CYCLE * REEL_STEP_PERCENT
const REEL_MAX_BOTTOM_PERCENT =
  -((REEL_CYCLE_COUNT * REEL_DIGITS_PER_CYCLE - 1) * REEL_STEP_PERCENT)

export const ODOMETER_REEL_DIGITS = Array.from(
  { length: REEL_CYCLE_COUNT * REEL_DIGITS_PER_CYCLE },
  (_, index) => index % REEL_DIGITS_PER_CYCLE,
)

export function getCanonicalReelPercent(digit: number): number {
  const safeDigit = Number.isFinite(digit)
    ? ((Math.trunc(digit) % REEL_DIGITS_PER_CYCLE) + REEL_DIGITS_PER_CYCLE) %
      REEL_DIGITS_PER_CYCLE
    : 0
  const percent = -(safeDigit * REEL_STEP_PERCENT)
  return Object.is(percent, -0) ? 0 : percent
}

export function computeReelSettleTarget(
  currentYPercent: number,
  targetDigit: number,
  extraCycles = 1,
): { fromYPercent: number; targetYPercent: number } {
  let wrapped = Number.isFinite(currentYPercent)
    ? currentYPercent % REEL_CYCLE_SPAN_PERCENT
    : 0
  if (wrapped > 0) wrapped -= REEL_CYCLE_SPAN_PERCENT
  if (Object.is(wrapped, -0)) wrapped = 0

  const baseTarget = getCanonicalReelPercent(targetDigit)
  const minDistance =
    extraCycles <= 0
      ? REEL_STEP_PERCENT
      : Math.min(2, extraCycles) * REEL_CYCLE_SPAN_PERCENT

  let candidate = baseTarget
  while (
    wrapped - candidate < minDistance &&
    candidate - REEL_CYCLE_SPAN_PERCENT >= REEL_MAX_BOTTOM_PERCENT
  ) {
    candidate -= REEL_CYCLE_SPAN_PERCENT
  }

  return {
    fromYPercent: wrapped,
    targetYPercent: Object.is(candidate, -0) ? 0 : candidate,
  }
}

export function computeSnapReelStepPx(fontSizePx: number): number {
  if (!Number.isFinite(fontSizePx) || fontSizePx <= 0) return 32
  return Math.max(16, Math.ceil((fontSizePx * 1.12) / 4) * 4)
}



