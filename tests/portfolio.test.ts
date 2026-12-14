import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildMoonDiscPath,
  calculateDaylightState,
  calculateMoonPhase,
  calculateSolarArcState,
  calculateWindBars,
  computeNetworkClockOrigin,
  computeReelSettleTarget,
  computeSnapReelStepPx,
  convertTemperature,
  extractClockDigits,
  extractLocalHHmm,
  formatConstantaClock,
  formatConstantaDate,
  formatFeelsLikeText,
  formatMinutesCompact,
  formatTemperatureParts,
  getCanonicalReelPercent,
  getNextSecondTickDelayMs,
  getSyncedEpochMs,
  getWeatherLabel,
  ODOMETER_REEL_DIGITS,
  parseCloudflareTraceTimestamp,
  parseTimeNowResponse,
  parseWeatherResponse,
  REEL_STEP_PERCENT,
  resolveWeatherScene,
  shouldReplayTelemetryOnIntroDone,
} from '../src/utils/telemetry.ts'
import {
  calculateSpotifyProgress,
  formatTrackDuration,
  getDiscordStatusMeta,
  parseLanyardResponse,
} from '../src/utils/lanyard.ts'
import {
  calculateAudioPreviewProgress,
  clampPreviewVolume,
  computeVerticalSliderVolume,
  computeVisualizerBars,
  decayVisualizerBars,
  DEFAULT_PREVIEW_VOLUME,
  extractSpotifyEmbedPreviewUrl,
  isValidSpotifyTrackId,
  normalizeConfiguredPreviewEndpoint,
  resolvePreviewRequestUrl,
  shouldUseLocalPreviewApi,
  VISUALIZER_BAR_COUNT,
  VISUALIZER_MIN_LEVEL,
} from '../src/utils/spotifyPreview.ts'
import {
  formatViewsLabel,
  hasRecordedViewInSession,
  markViewRecordedInSession,
  parseSiteViewsCount,
} from '../src/utils/viewsCounter.ts'
import {
  computeDotSpacing,
  computeMagneticSceneSnapTarget,
  computeMaxCornerDistance,
  computeMusicBarLevel,
  computeRippleImpulse,
  computeTouchDirectionalSceneSnapTarget,
  projectPoint,
  seedCodingNodes,
} from '../src/utils/canvasMath.ts'
import {
  computeMagneticOffset,
  computeScenePinDistance,
  isTouchOrCoarsePointer,
  resolveAnchorSectionId,
  resolveSceneScrollContainerHeight,
  resolveStickyHeaderHref,
  resolveStickyHeaderLabel,
  shouldClearAnchorHashOnLoad,
  shouldEnableCursorInteractions,
} from '../src/utils/scrollHeader.ts'
import {
  buildPhotoRecord,
  formatShutter,
} from '../vite-plugin-pixel-gallery.ts'
import {
  computeDockLayoutFrame,
  computeDockProximityBlend,
  DOCK_CONFIG,
  DOCK_PROXIMITY,
  spr,
} from '../src/lib/dockMath.ts'
import {
  computeSceneFieldMorph,
  dampSceneProgress,
  interpolateSceneGradient,
  SCENE_PALETTES,
} from '../src/lib/sceneField.ts'
import {
  computeSwipeNavigationDelta,
  formatPhotoCounter,
  resolveCarouselAdjacentIndices,
  stepGalleryIndex,
  wrapGalleryIndex,
} from '../src/utils/galleryCarousel.ts'
import {
  computeWordmarkMorphTransform,
  CUTSCENE_LINES,
  pickCutsceneLine,
} from '../src/utils/introLoader.ts'
import {
  ASCII_EYE_RAMP,
  createAsciiEyeShaderEngine,
  EYE_SHADE_LEVELS,
  EYE_SHADER_TIMING,
} from '../src/utils/asciiEyeShader.ts'
import {
  createBootTimeline,
  evaluateBootFrame,
} from '../src/utils/bootSequence.ts'
import {
  buildFallbackAsciiEyeSplit,
  clearTelemetryParticlePool,
  computeBoxSignedDistance,
  createTelemetryParticlePool,
  getEyeSplitParticleCount,
  isReadableForegroundCssColor,
  MONOCHROME_PARTICLE_SHADES,
  sampleAsciiEyeSeedsFromFrame,
  spawnEyeSplitBurst,
  stepTelemetryParticlePool,
  TELEMETRY_FIELD_CONFIG,
  type HeroCopyTarget,
  type TelemetryClusterBox,
} from '../src/utils/telemetryField.ts'
import {
  buildDiscordWebhookPayload,
  isAutoPinFlagEnabled,
  isSubmissionsRouteUnavailableStatus,
  isValidDiscordWebhookUrl,
  mergePinnedSubmissions,
  parseFirestorePinnedDoc,
  resolveSubmissionsRequestUrl,
  SUBMISSION_LIMITS,
  validateSubmissionDraft,
  type PinnedSubmissionItem,
} from '../src/utils/submissions.ts'
import {
  buildAmbientPreviewWavBytes,
  isSafePlayableAudioUrl,
  resolveSongPreviewTarget,
} from '../src/utils/favoriteAudio.ts'
import { buildRouteTarget, resolveRouteFromLocation } from '../src/utils/routes.ts'
import {
  buildPlaceholderCoverDataUri,
  buildSongCardTheme,
  computeHorizontalSliderRatio,
  computeScrubTargetTimeSec,
  extractAverageColorFromRgbaPixels,
  extractPaletteFromRgbaPixels,
  getFallbackAlbumPalette,
  splitPodiumAndRestSongs,
} from '../src/utils/albumPalette.ts'
import {
  buildSquircleSvgPath,
  DEFAULT_SQUIRCLE_EXPONENT,
  sampleSquircleCorners,
} from '../src/utils/squircle.ts'
import { FAVORITE_SONGS } from '../src/data/favoriteSongs.ts'
import { QUOTES } from '../src/data/quotes.ts'
import {
  computePressureFrame,
  computePressureLayerVisuals,
  computePressureTargetsInto,
  computeQuoteDisplayTypography,
  createCharSpringStates,
  createPressureScratch,
  createPressureTargetArray,
  formatQuoteVariationSettings,
  PRESSURE_TEXT_CONFIG,
  scalePressureConfigForFontSize,
  splitQuoteWords,
  stepPressureSprings,
} from '../src/utils/pressureText.ts'

test('parseWeatherResponse extracts finite metrics and local HH:mm sunrise/sunset', () => {
  const parsed = parseWeatherResponse({
    current: {
      temperature_2m: 14.36,
      apparent_temperature: 12.1,
      weather_code: 2,
      wind_speed_10m: 18.4,
    },
    daily: {
      sunrise: ['2026-11-30T07:19'],
      sunset: ['2026-11-30T16:28'],
    },
  })

  assert.equal(parsed.temperature, 14.36)
  assert.equal(parsed.apparentTemperature, 12.1)
  assert.equal(parsed.weatherCode, 2)
  assert.equal(parsed.windSpeed, 18.4)
  assert.equal(parsed.sunrise, '07:19')
  assert.equal(parsed.sunset, '16:28')
})

test('parseWeatherResponse falls back to null for invalid or missing values', () => {
  const parsed = parseWeatherResponse({
    current: {
      temperature_2m: Number.NaN,
      apparent_temperature: 'bad',
      weather_code: null,
    },
    daily: {
      sunrise: ['invalid'],
      sunset: [],
    },
  })

  assert.deepEqual(parsed, {
    temperature: null,
    apparentTemperature: null,
    weatherCode: null,
    windSpeed: null,
    sunrise: null,
    sunset: null,
  })
  assert.equal(extractLocalHHmm('2026-11-30T07:19'), '07:19')
  assert.equal(extractLocalHHmm(null), null)
})

test('getWeatherLabel maps WMO codes accurately', () => {
  assert.equal(getWeatherLabel(0), 'Clear')
  assert.equal(getWeatherLabel(1), 'Partly cloudy')
  assert.equal(getWeatherLabel(2), 'Partly cloudy')
  assert.equal(getWeatherLabel(3), 'Overcast')
  assert.equal(getWeatherLabel(45), 'Fog')
  assert.equal(getWeatherLabel(53), 'Drizzle')
  assert.equal(getWeatherLabel(61), 'Rain')
  assert.equal(getWeatherLabel(71), 'Snow')
  assert.equal(getWeatherLabel(80), 'Showers')
  assert.equal(getWeatherLabel(85), 'Snow showers')
  assert.equal(getWeatherLabel(95), 'Thunderstorm')
  assert.equal(getWeatherLabel(null), '—')
})

test('resolveWeatherScene maps WMO weather codes and falls back to temperature thresholds', () => {
  assert.equal(resolveWeatherScene(0, 22), 'clear')
  assert.equal(resolveWeatherScene(1, 12), 'partly-cloudy')
  assert.equal(resolveWeatherScene(2, -1), 'partly-cloudy')
  assert.equal(resolveWeatherScene(3, 18), 'cloudy')
  assert.equal(resolveWeatherScene(45, 8), 'fog')
  assert.equal(resolveWeatherScene(48, 8), 'fog')
  assert.equal(resolveWeatherScene(53, 9), 'drizzle')
  assert.equal(resolveWeatherScene(61, 11), 'rain')
  assert.equal(resolveWeatherScene(80, 14), 'rain')
  assert.equal(resolveWeatherScene(71, -2), 'snow')
  assert.equal(resolveWeatherScene(85, 0), 'snow')
  assert.equal(resolveWeatherScene(95, 19), 'thunderstorm')

  // Temperature fallbacks when WMO code is unavailable
  assert.equal(resolveWeatherScene(null, -3), 'snow')
  assert.equal(resolveWeatherScene(null, 0), 'snow')
  assert.equal(resolveWeatherScene(null, 5), 'cloudy')
  assert.equal(resolveWeatherScene(null, 15), 'partly-cloudy')
  assert.equal(resolveWeatherScene(null, 25), 'clear')
  assert.equal(resolveWeatherScene(null, null), 'unknown')
})

test('formatTemperatureParts handles positive, negative, and null temperatures cleanly', () => {
  assert.deepEqual(formatTemperatureParts(null), {
    available: false,
    isNegative: false,
    wholeDigits: [],
    fractionDigits: [],
  })

  assert.deepEqual(formatTemperatureParts(14.36), {
    available: true,
    isNegative: false,
    wholeDigits: [1, 4],
    fractionDigits: [4],
  })

  assert.deepEqual(formatTemperatureParts(-3.2), {
    available: true,
    isNegative: true,
    wholeDigits: [3],
    fractionDigits: [2],
  })
})

test('convertTemperature and formatFeelsLikeText toggle cleanly between Celsius and Fahrenheit', () => {
  assert.equal(convertTemperature(null, 'C'), null)
  assert.equal(convertTemperature(null, 'F'), null)
  assert.equal(convertTemperature(0, 'F'), 32)
  assert.equal(convertTemperature(-2.2, 'F')?.toFixed(1), '28.0')
  assert.equal(convertTemperature(-20, 'F'), -4)
  assert.equal(convertTemperature(14.5, 'C'), 14.5)

  assert.equal(formatFeelsLikeText(null, 'C'), 'Feels —')
  assert.equal(formatFeelsLikeText(null, 'F'), 'Feels —')
  assert.equal(formatFeelsLikeText(-8, 'C'), 'Feels −8°C')
  assert.equal(formatFeelsLikeText(-8, 'F'), 'Feels 18°F')
  assert.equal(formatFeelsLikeText(-20, 'F'), 'Feels −4°F')

  const fahrenheitParts = formatTemperatureParts(convertTemperature(-2.2, 'F'))
  assert.deepEqual(fahrenheitParts, {
    available: true,
    isNegative: false,
    wholeDigits: [2, 8],
    fractionDigits: [0],
  })
})

test('calculateMoonPhase and buildMoonDiscPath produce valid spherical lunation values', () => {
  const knownNewMoon = new Date('2000-01-06T18:14:00Z')
  const newMoon = calculateMoonPhase(knownNewMoon)
  assert.equal(newMoon.name, 'New moon')
  assert.ok(newMoon.illumination >= 0 && newMoon.illumination <= 0.05)

  const fullDate = new Date(knownNewMoon.getTime() + 14.765 * 86_400_000)
  const fullMoon = calculateMoonPhase(fullDate)
  assert.equal(fullMoon.name, 'Full moon')
  assert.ok(fullMoon.illumination > 0.95)
  assert.ok(buildMoonDiscPath(fullMoon.phase, 1, 40, 40, 27)?.includes('A 27 27'))
  assert.equal(buildMoonDiscPath(0, 0.0005, 40, 40, 27), null)
})

test('calculateDaylightState accurately marks daytime vs night in Europe/Bucharest', () => {
  // 2026-11-30T10:00:00Z is 12:00 in Europe/Bucharest (UTC+2 in November)
  const noonUtc = new Date('2026-11-30T10:00:00Z')
  const dayState = calculateDaylightState(noonUtc, '07:00', '17:00')
  assert.equal(dayState.isDay, true)
  assert.ok(dayState.progress !== null && Math.abs(dayState.progress - 0.5) < 0.01)

  // 2026-11-30T20:00:00Z is 22:00 in Europe/Bucharest -> Night, no progress marker
  const nightUtc = new Date('2026-11-30T20:00:00Z')
  const nightState = calculateDaylightState(nightUtc, '07:00', '17:00')
  assert.equal(nightState.isDay, false)
  assert.equal(nightState.progress, null)

  // Solar horizon arc: solar noon peaks above horizon (cx=90, y=10) with "Sets in 5h"
  const solarDay = calculateSolarArcState(noonUtc, '07:00', '17:00')
  assert.equal(solarDay.isDay, true)
  assert.equal(solarDay.countdownLabel, 'Sets in 5h')
  assert.ok(solarDay.sunX !== null && Math.abs(solarDay.sunX - 90) < 0.5)
  assert.ok(solarDay.sunY !== null && solarDay.sunY < 12)

  // Solar horizon arc at night: sits below horizon (y > 38) with "Rises in 9h"
  const solarNight = calculateSolarArcState(nightUtc, '07:00', '17:00')
  assert.equal(solarNight.isDay, false)
  assert.equal(solarNight.countdownLabel, 'Rises in 9h')
  assert.ok(solarNight.sunY !== null && solarNight.sunY > 38)
  assert.equal(formatMinutesCompact(134), '2h 14m')
})

test('calculateWindBars computes offline and active bar heights', () => {
  const offline = calculateWindBars(null)
  assert.equal(offline.length, 6)
  assert.ok(offline.every((b) => b.height === 3 && !b.active))

  const strong = calculateWindBars(45)
  assert.equal(strong.length, 6)
  assert.ok(strong.every((b) => b.active))
  assert.equal(strong[3].height, 10)
})

test('hero canvas projection, ripple math, coding nodes, and music level behave as specified', () => {
  assert.equal(computeDotSpacing(1440, 900), 35)
  assert.equal(computeDotSpacing(390, 844), 28)

  const projected = projectPoint(0, 0, 0, 500, 400, 1, 0, 1, 0)
  assert.equal(projected.x, 500)
  assert.equal(projected.y, 400)
  assert.ok(Math.abs(projected.scale - 780 / 900) < 1e-9)

  const maxDist = computeMaxCornerDistance(100, 100, 1000, 800)
  assert.ok(maxDist > 900)

  const impulse = computeRippleImpulse(144, 100, [
    { x: 100, y: 100, age: 0, maxDist },
  ])
  assert.ok(impulse > 0.9)

  const nodes = seedCodingNodes(600, 380)
  assert.ok(nodes.length >= 18 && nodes.length <= 40)

  const level = computeMusicBarLevel(0, 0, 1, 1, 0)
  assert.equal(level, 1)

  for (let px = -1; px <= 1; px += 0.25) {
    const rest = computeMusicBarLevel(px, 0, 0.5, 0, 0, false, 0.4)
    assert.ok(rest >= 0.16 && rest <= 0.35, `Expected calm resting wave at px=${px}, got ${rest}`)
  }

  // Midway through pulse decay (pulse = 0.5), ripple ring expands outward (~0.675 from origin)
  const midCenter = computeMusicBarLevel(0, 0, 0.5, 0.5, 0, false, 0)
  const midRing = computeMusicBarLevel(0.675, 0, 0.5, 0.5, 0, false, 0)
  assert.ok(midRing > midCenter)
})

test('vite-plugin-pixel-gallery EXIF formatting matches specification', () => {
  assert.equal(formatShutter(0.008), '1/125s')
  assert.equal(formatShutter(2), '2s')
  assert.equal(formatShutter(1.5), '1.5s')
  assert.equal(formatShutter(undefined), null)

  const record = buildPhotoRecord('34305.jpg', 0, {
    Model: 'Pixel 7 Pro',
    FocalLength: 6.81,
    FocalLengthIn35mmFormat: 24,
    FNumber: 1.85,
    ExposureTime: 1 / 250,
    ISO: 64,
    DateTimeOriginal: new Date('2025-08-15T12:00:00Z'),
    ExifImageWidth: 4080,
    ExifImageHeight: 3072,
  })

  assert.equal(record.id, 'photo-1')
  assert.equal(record.src, '/photos/34305.jpg')
  assert.equal(record.camera, 'Pixel 7 Pro')
  assert.equal(record.specs, '24mm · f/1.9 · 1/250s · ISO 64')
  assert.equal(record.date, 'Aug 2025')
  assert.equal(record.width, 4080)
  assert.equal(record.height, 3072)

  const emptyRecord = buildPhotoRecord('fallback.jpg', 1, null)
  assert.equal(emptyRecord.camera, 'Pixel 7 Pro')
  assert.equal(emptyRecord.specs, '')
  assert.equal(emptyRecord.date, null)
})

test('computeMagneticSceneSnapTarget captures entry, snaps to nearest scene, and releases cleanly', () => {
  const base = {
    start: 900,
    end: 2100,
    viewportHeight: 900,
    sceneCount: 4,
    holdDuration: 0.65,
  }

  // High in hero: do not pull down
  assert.equal(computeMagneticSceneSnapTarget({ ...base, scrollY: 300 }), null)

  // Inside entry capture band above ScrollScenes: pull to scene 0 (900)
  assert.equal(computeMagneticSceneSnapTarget({ ...base, scrollY: 650 }), 900)

  // Already aligned within tolerance: no-op
  assert.equal(computeMagneticSceneSnapTarget({ ...base, scrollY: 901 }), null)

  // 65% of the way from scene 0 (900) to scene 1 (~1229): pull forward to scene 1
  const total = 3 + 0.65
  const scene1 = Math.round(900 + (2100 - 900) * (1 / total))
  const scene2 = Math.round(900 + (2100 - 900) * (2 / total))
  assert.equal(computeMagneticSceneSnapTarget({ ...base, scrollY: 1120 }), scene1)
  assert.equal(computeMagneticSceneSnapTarget({ ...base, scrollY: 1500 }), scene2)

  // Past exit threshold toward #photos: release freely
  assert.equal(computeMagneticSceneSnapTarget({ ...base, scrollY: 2060 }), null)
})

test('touch scroll helpers scale pinned distance and advance one scene cleanly without trapping', () => {
  assert.equal(isTouchOrCoarsePointer(false, 0), false)
  assert.equal(isTouchOrCoarsePointer(true, 0), true)
  assert.equal(isTouchOrCoarsePointer(false, 5), true)

  // Desktop preserves compact 300px/scene distance; touch expands to ~152vh/scene
  assert.equal(computeScenePinDistance(4, 900, false), 1200)
  assert.equal(computeScenePinDistance(4, 844, true), 5132)
  assert.equal(computeScenePinDistance(4, 1180, true), 7176)
  assert.equal(resolveSceneScrollContainerHeight(844, 920), 844)
  assert.equal(resolveSceneScrollContainerHeight(0, 844), 844)

  const start = 844
  const span = 5132
  const end = start + span
  const total = 3 + 0.65
  const anchor = (idx: number) => Math.round(start + span * (idx / total))
  const base = {
    start,
    end,
    viewportHeight: 844,
    sceneCount: 4,
    holdDuration: 0.65,
  }

  // Gentle 40% forward thumb swipe from scene 0 (~420px) still advances cleanly to scene 1
  assert.equal(
    computeTouchDirectionalSceneSnapTarget({
      ...base,
      gestureStartScrollY: anchor(0),
      scrollY: anchor(0) + 420,
    }),
    anchor(1),
  )

  // Fast 75% flick with momentum from scene 0 (~1.25 steps) stays on scene 1 rather than skipping to 2/3
  assert.equal(
    computeTouchDirectionalSceneSnapTarget({
      ...base,
      gestureStartScrollY: anchor(0),
      scrollY: anchor(1) + 320,
    }),
    anchor(1),
  )

  // Reverse swipe upward from scene 2 settles cleanly onto scene 1
  assert.equal(
    computeTouchDirectionalSceneSnapTarget({
      ...base,
      gestureStartScrollY: anchor(2),
      scrollY: anchor(2) - 460,
    }),
    anchor(1),
  )

  // Micro nudge (< stepTrigger) settles cleanly back onto current scene
  assert.equal(
    computeTouchDirectionalSceneSnapTarget({
      ...base,
      gestureStartScrollY: anchor(1),
      scrollY: anchor(1) + 28,
    }),
    anchor(1),
  )

  // Entering from hero lands on scene 0 (tech)
  assert.equal(
    computeTouchDirectionalSceneSnapTarget({
      ...base,
      gestureStartScrollY: 200,
      scrollY: anchor(0) + 260,
    }),
    anchor(0),
  )

  // Boundary escape: swiping UP from scene 0 or DOWN from scene 3 never traps user
  assert.equal(
    computeTouchDirectionalSceneSnapTarget({
      ...base,
      gestureStartScrollY: anchor(0),
      scrollY: anchor(0) - 180,
    }),
    null,
  )
  assert.equal(
    computeTouchDirectionalSceneSnapTarget({
      ...base,
      gestureStartScrollY: anchor(3),
      scrollY: anchor(3) + 180,
    }),
    null,
  )
})

test('resolveStickyHeaderLabel tracks scroll position across hero, ScrollScenes, photos, and reduced-motion', () => {
  const base = {
    viewportHeight: 900,
    scenesStart: 900,
    scenesEnd: 2124,
    photosTop: 3024,
    reducedMotion: false,
  }

  // Hero top
  assert.equal(resolveStickyHeaderLabel({ ...base, scrollY: 0 }), 'slowframes')

  // Entering ScrollScenes capture lead
  assert.equal(resolveStickyHeaderLabel({ ...base, scrollY: 650 }), 'tech')
  assert.equal(resolveStickyHeaderLabel({ ...base, scrollY: 900 }), 'tech')

  // Active ScrollScenes plateaus matching ScrollTrigger timeline
  const total = 3 + 0.65
  const gamingY = Math.round(900 + (2124 - 900) * (1 / total))
  const musicY = Math.round(900 + (2124 - 900) * (2 / total))
  const photoSceneY = Math.round(900 + (2124 - 900) * (3 / total))
  assert.equal(resolveStickyHeaderLabel({ ...base, scrollY: gamingY }), 'gaming')
  assert.equal(resolveStickyHeaderLabel({ ...base, scrollY: musicY }), 'music')
  assert.equal(resolveStickyHeaderLabel({ ...base, scrollY: photoSceneY }), 'photography')

  // Gallery section reached
  assert.equal(resolveStickyHeaderLabel({ ...base, scrollY: 2700 }), 'photos')

  // Reduced motion stacked scenes fallback
  assert.equal(
    resolveStickyHeaderLabel({
      scrollY: 1450,
      viewportHeight: 900,
      scenesStart: null,
      scenesEnd: null,
      photosTop: 2800,
      reducedMotion: true,
      stackedSceneTops: [
        { id: 'tech', top: 900 },
        { id: 'gaming', top: 1300 },
        { id: 'music', top: 1700 },
        { id: 'photography', top: 2100 },
      ],
    }),
    'music',
  )
})

test('computeMagneticOffset and resolveStickyHeaderHref clamp cursor attraction within subtle header bounds', () => {
  const rect = { left: 100, top: 10, width: 120, height: 30 }

  // Dead center produces zero offset
  assert.deepEqual(computeMagneticOffset(160, 25, rect), { x: 0, y: 0 })

  // Right/bottom edge produces positive bounded max shift
  assert.deepEqual(computeMagneticOffset(220, 40, rect), { x: 8, y: 4 })

  // Far past left/top edge still clamps cleanly to [-maxShiftX, -maxShiftY]
  assert.deepEqual(computeMagneticOffset(0, -50, rect), { x: -8, y: -4 })

  // Degenerate or non-finite inputs safely return zero offset
  assert.deepEqual(computeMagneticOffset(Number.NaN, 25, rect), { x: 0, y: 0 })
  assert.deepEqual(computeMagneticOffset(160, 25, { left: 0, top: 0, width: 0, height: 30 }), {
    x: 0,
    y: 0,
  })

  assert.equal(resolveStickyHeaderHref('slowframes'), '#')
  assert.equal(resolveStickyHeaderHref('tech'), '#scenes')
  assert.equal(resolveStickyHeaderHref('photos'), '#photos')
})

test('computeDockLayoutFrame calculates rest width, Gaussian magnification, 3D tilt, and reduced-motion stillness', () => {
  const { BASE, GAP, PAD, ENTRANCE_DURATION } = DOCK_CONFIG
  const expectedRestWidth = 4 * BASE + 3 * GAP + 2 * PAD

  // Settled rest state
  const rest = computeDockLayoutFrame({
    count: 4,
    pointerX: expectedRestWidth / 2,
    hoverBlend: 0,
    entranceTime: ENTRANCE_DURATION,
  })
  assert.ok(Math.abs(rest.dockWidth - expectedRestWidth) < 0.01)
  assert.equal(rest.dockOpacity, 1)
  assert.equal(rest.slots.length, 4)
  for (const slot of rest.slots) {
    assert.ok(Math.abs(slot.scale - 1) < 0.001)
    assert.equal(slot.labelOpacity, 0)
  }

  // Hovering directly over slot 1 (TikTok): slot 1 magnifies most, dock widens, neighbor tilts toward cursor, specY follows pointerY
  const slot1RestCenter = PAD + BASE + GAP + BASE / 2
  const hovered = computeDockLayoutFrame({
    count: 4,
    pointerX: slot1RestCenter,
    pointerY: 58,
    hoverBlend: 1,
    entranceTime: ENTRANCE_DURATION,
  })
  assert.ok(hovered.dockWidth > expectedRestWidth)
  assert.ok(hovered.slots[1].scale > 1.3)
  assert.ok(hovered.slots[1].scale > hovered.slots[0].scale)
  assert.ok(hovered.slots[1].translateY < 0)
  assert.ok(hovered.slots[1].labelOpacity > 0.9)
  assert.ok(hovered.slots[0].tiltY > 0) // slot 0 is to the left of pointer -> positive rotateY toward cursor
  assert.ok(hovered.slots[2].tiltY < 0) // slot 2 is to the right of pointer -> negative rotateY toward cursor
  assert.equal(hovered.specY, 58)

  // Vertical tiltX responds smoothly to approaching above vs below
  const fromAbove = computeDockLayoutFrame({
    count: 4,
    pointerX: slot1RestCenter,
    pointerY: -10,
    hoverBlend: 0.7,
    entranceTime: ENTRANCE_DURATION,
  })
  const fromBelow = computeDockLayoutFrame({
    count: 4,
    pointerX: slot1RestCenter,
    pointerY: DOCK_CONFIG.HEIGHT + 16,
    hoverBlend: 0.7,
    entranceTime: ENTRANCE_DURATION,
  })
  assert.ok(fromAbove.slots[1].tiltX > 0)
  assert.ok(fromBelow.slots[1].tiltX < 0)

  // Proximity ramp triggers smoothly when approaching from left, right, above (up), and below (down)
  const iconTop = (DOCK_CONFIG.HEIGHT - BASE) / 2
  const iconBottom = iconTop + BASE
  const iconLeft = PAD
  const iconRight = PAD + 4 * BASE + 3 * GAP

  assert.equal(
    computeDockProximityBlend({ count: 4, localX: slot1RestCenter, localY: DOCK_CONFIG.HEIGHT / 2 }),
    1,
  )
  const nearLeft = computeDockProximityBlend({
    count: 4,
    localX: iconLeft - DOCK_PROXIMITY.APPROACH_X * 0.45,
    localY: DOCK_CONFIG.HEIGHT / 2,
  })
  const nearRight = computeDockProximityBlend({
    count: 4,
    localX: iconRight + DOCK_PROXIMITY.APPROACH_X * 0.45,
    localY: DOCK_CONFIG.HEIGHT / 2,
  })
  const nearTop = computeDockProximityBlend({
    count: 4,
    localX: slot1RestCenter,
    localY: iconTop - DOCK_PROXIMITY.APPROACH_TOP * 0.45,
  })
  const nearBottom = computeDockProximityBlend({
    count: 4,
    localX: slot1RestCenter,
    localY: iconBottom + DOCK_PROXIMITY.APPROACH_BOTTOM * 0.45,
  })
  assert.ok(nearLeft > 0.4 && nearLeft < 0.8)
  assert.ok(nearRight > 0.4 && nearRight < 0.8)
  assert.ok(nearTop > 0.4 && nearTop < 0.8)
  assert.ok(nearBottom > 0.4 && nearBottom < 0.8)

  assert.equal(
    computeDockProximityBlend({
      count: 4,
      localX: iconLeft - DOCK_PROXIMITY.APPROACH_X - 5,
      localY: DOCK_CONFIG.HEIGHT / 2,
    }),
    0,
  )
  assert.equal(
    computeDockProximityBlend({
      count: 4,
      localX: slot1RestCenter,
      localY: iconTop - DOCK_PROXIMITY.APPROACH_TOP - 5,
    }),
    0,
  )
  assert.equal(
    computeDockProximityBlend({
      count: 4,
      localX: slot1RestCenter,
      localY: iconBottom + DOCK_PROXIMITY.APPROACH_BOTTOM + 5,
    }),
    0,
  )

  // Reduced motion renders full resting geometry at entranceTime = 0
  const reduced = computeDockLayoutFrame({
    count: 4,
    pointerX: expectedRestWidth / 2,
    hoverBlend: 0,
    entranceTime: 0,
    reducedMotion: true,
  })
  assert.ok(Math.abs(reduced.dockWidth - expectedRestWidth) < 0.01)
  assert.equal(reduced.dockOpacity, 1)
  assert.equal(reduced.specY, DOCK_CONFIG.HEIGHT / 2)
  assert.equal(spr(1), 1)
})

test('SCENE_PALETTES and computeSceneFieldMorph track ScrollScenes plateaus and transitions', () => {
  assert.deepEqual(
    SCENE_PALETTES.map((p) => [p.id, p.indexLabel]),
    [
      ['tech', '01'],
      ['gaming', '02'],
      ['music', '03'],
      ['photography', '04'],
    ],
  )

  const hold = 0.65
  const total = 3 + hold

  // Start plateau stays pinned to scene 0
  assert.deepEqual(computeSceneFieldMorph(0, 4, hold), { i0: 0, i1: 1, mx: 0 })
  assert.deepEqual(computeSceneFieldMorph(0.04 / total, 4, hold), { i0: 0, i1: 1, mx: 0 })

  // Mid-transition between coding (0) and gaming (1) interpolates mx smoothly
  const mid = computeSceneFieldMorph(0.5 / total, 4, hold)
  assert.equal(mid.i0, 0)
  assert.equal(mid.i1, 1)
  assert.ok(mid.mx > 0.25 && mid.mx < 0.75)

  // Settle tail before next scene reaches full morph mx=1
  const settled = computeSceneFieldMorph(0.96 / total, 4, hold)
  assert.deepEqual(settled, { i0: 0, i1: 1, mx: 1 })

  // Final hold plateau pins cleanly on photography (index 3)
  assert.deepEqual(computeSceneFieldMorph(3 / total, 4, hold), { i0: 3, i1: 3, mx: 0 })
  assert.deepEqual(computeSceneFieldMorph(1, 4, hold), { i0: 3, i1: 3, mx: 0 })

  // Exponential damping glides gradually on huge fast-scroll jumps rather than snapping
  const step1 = dampSceneProgress(0, 0.9, 1 / 60)
  const step2 = dampSceneProgress(step1, 0.9, 1 / 60)
  assert.ok(step1 > 0.05 && step1 < 0.2)
  assert.ok(step2 > step1 && step2 < 0.35)
  assert.equal(dampSceneProgress(0.8998, 0.9, 1 / 60), 0.9)

  // Continuous multi-layer gradient interpolation shifts focus, color, and CSS layers smoothly across scenes
  const techGrad = interpolateSceneGradient(0, 4, hold)
  const midGrad = interpolateSceneGradient(0.5 / total, 4, hold)
  const musicGrad = interpolateSceneGradient(2 / total, 4, hold)
  const photoGrad = interpolateSceneGradient(1, 4, hold)

  assert.equal(techGrad.focusX, SCENE_PALETTES[0].focusX)
  assert.equal(techGrad.focusY, SCENE_PALETTES[0].focusY)
  assert.ok(midGrad.focusX < SCENE_PALETTES[0].focusX && midGrad.focusX > SCENE_PALETTES[1].focusX)
  assert.equal(musicGrad.focusX, SCENE_PALETTES[2].focusX)
  assert.equal(photoGrad.focusX, SCENE_PALETTES[3].focusX)
  assert.notDeepEqual(techGrad.warmRgb, photoGrad.warmRgb)
  assert.ok(techGrad.cssBackground.includes('radial-gradient('))
  assert.ok(techGrad.cssBackground.includes('linear-gradient('))
})

test('formatConstantaClock handles 24h military and 12h AM/PM formats accurately', () => {
  // Midnight in Bucharest (22:00 UTC)
  const midnight = new Date('2026-11-30T22:00:00Z')
  const mid24 = formatConstantaClock(midnight, '24h')
  assert.equal(mid24.formattedTime, '00:00:00')
  assert.equal(mid24.hours, '00')
  assert.equal(mid24.period, 'am')
  assert.equal(mid24.is12Hour, false)
  assert.equal(mid24.fullLabel, '00:00:00')

  const mid12 = formatConstantaClock(midnight, '12h')
  assert.equal(mid12.formattedTime, '12:00:00')
  assert.equal(mid12.hours, '12')
  assert.equal(mid12.period, 'am')
  assert.equal(mid12.is12Hour, true)
  assert.equal(mid12.fullLabel, '12:00:00 am')

  // Afternoon in Bucharest (13:15:30 UTC -> 15:15:30)
  const afternoon = new Date('2026-11-30T13:15:30Z')
  const aft24 = formatConstantaClock(afternoon, '24h')
  assert.equal(aft24.formattedTime, '15:15:30')
  assert.equal(aft24.hours, '15')
  assert.equal(aft24.period, 'pm')
  assert.equal(aft24.is12Hour, false)

  const aft12 = formatConstantaClock(afternoon, '12h')
  assert.equal(aft12.formattedTime, '03:15:30')
  assert.equal(aft12.hours, '03')
  assert.equal(aft12.period, 'pm')
  assert.equal(aft12.is12Hour, true)
  assert.equal(aft12.fullLabel, '03:15:30 pm')

  // Noon in Bucharest (10:00:00 UTC -> 12:00:00)
  const noon = new Date('2026-11-30T10:00:00Z')
  const noon12 = formatConstantaClock(noon, '12h')
  assert.equal(noon12.formattedTime, '12:00:00')
  assert.equal(noon12.period, 'pm')
})

test('formatConstantaDate formats local date in Europe/Bucharest timezone', () => {
  // 2026-11-30T22:30:00Z is already 2026-12-01T00:30:00 in Europe/Bucharest (UTC+2)
  const rollover = new Date('2026-11-30T22:30:00Z')
  const dateRollover = formatConstantaDate(rollover)
  assert.equal(dateRollover.weekday, 'Tue')
  assert.equal(dateRollover.day, '01')
  assert.equal(dateRollover.month, 'Dec')
  assert.equal(dateRollover.year, '2026')
  assert.equal(dateRollover.formattedDate, '01 Dec 2026')
  assert.equal(dateRollover.fullLabel, 'Tue · 01 Dec 2026')

  // Earlier on same UTC day (12:00 UTC -> 14:00 EET on Mon 30 Nov 2026)
  const earlier = new Date('2026-11-30T12:00:00Z')
  const dateEarlier = formatConstantaDate(earlier)
  assert.equal(dateEarlier.weekday, 'Mon')
  assert.equal(dateEarlier.formattedDate, '30 Nov 2026')
  assert.equal(dateEarlier.fullLabel, 'Mon · 30 Nov 2026')
})

test('parseLanyardResponse and calculateSpotifyProgress parse Discord, game, and Spotify payloads cleanly', () => {
  const parsedIdle = parseLanyardResponse({
    success: true,
    data: {
      discord_user: {
        id: '805446922901913641',
        username: 'numaiambere',
        global_name: 'vīx2pøwerëd',
        avatar: '87280089efb79b0d553a96190e81e050',
        primary_guild: { identity_enabled: true, tag: 'ʚɞ' },
      },
      discord_status: 'idle',
      active_on_discord_desktop: true,
      activities: [{ type: 0, name: 'Fortnite', details: 'Battle Royale' }],
      listening_to_spotify: false,
      spotify: null,
    },
  })

  assert.equal(parsedIdle.loaded, true)
  assert.equal(parsedIdle.user.displayName, 'vīx2pøwerëd')
  assert.equal(parsedIdle.user.guildTag, 'ʚɞ')
  assert.equal(parsedIdle.status, 'idle')
  assert.deepEqual(parsedIdle.platforms, ['Desktop'])
  assert.equal(parsedIdle.gameActivity?.name, 'Fortnite')
  assert.equal(parsedIdle.spotify, null)
  assert.ok(parsedIdle.user.avatarUrl?.includes('805446922901913641'))

  // Direct WebSocket PRESENCE_UPDATE format (unwrapped) with active Spotify track
  const parsedSpotify = parseLanyardResponse({
    discord_user: { id: '805446922901913641', username: 'numaiambere', avatar: 'a_anim123' },
    discord_status: 'online',
    listening_to_spotify: true,
    spotify: {
      track_id: '4uLU6hMCjMI75M1A2tKUQC',
      song: 'Never Gonna Give You Up',
      artist: 'Rick Astley',
      album: 'Whenever You Need Somebody',
      album_art_url: 'https://i.scdn.co/image/test',
      timestamps: { start: 1_000_000, end: 1_200_000 },
    },
  })

  assert.equal(parsedSpotify.status, 'online')
  assert.ok(parsedSpotify.user.avatarUrl?.endsWith('.gif?size=128'))
  assert.equal(parsedSpotify.spotify?.song, 'Never Gonna Give You Up')
  assert.equal(
    parsedSpotify.spotify?.trackUrl,
    'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
  )

  const progress = calculateSpotifyProgress(1_000_000, 1_200_000, 1_100_000)
  assert.equal(progress.elapsedLabel, '1:40')
  assert.equal(progress.durationLabel, '3:20')
  assert.equal(progress.progressRatio, 0.5)
  assert.equal(formatTrackDuration(65), '1:05')
  assert.equal(getDiscordStatusMeta('dnd').label, 'DND')
})

test('network time sync helpers override local clock drift and align second ticks', () => {
  // Primary time.now response
  const utcMs = parseTimeNowResponse({
    utc_datetime: '2026-12-01T10:24:07.500000Z',
    unixtime: 1796120647,
  })
  assert.equal(utcMs, Date.parse('2026-12-01T10:24:07.500Z'))
  assert.equal(parseTimeNowResponse({ bad: true }), null)

  // Cloudflare trace fallback
  const traceMs = parseCloudflareTraceTimestamp('fl=929f71\nts=1796120653.250\nuag=test\n')
  assert.equal(traceMs, 1796120653250)
  assert.equal(parseCloudflareTraceTimestamp('no timestamp here'), null)

  // Suppose client Date.now() is 40 seconds wrong, performance.now() ran 100ms -> 220ms
  const serverUtcMs = Date.parse('2026-12-01T10:24:07.500Z')
  const origin = computeNetworkClockOrigin(serverUtcMs, 100, 220) // rtt = 120ms -> +60ms compensation
  const syncedAt520 = getSyncedEpochMs(origin, 520, 12345) // +300ms after responseEnd
  assert.equal(syncedAt520, serverUtcMs + 60 + 300)

  // Fallback uses device clock only before network sync completes
  assert.equal(getSyncedEpochMs(null, 520, 999999), 999999)

  // Second-boundary alignment schedules right after next second rollover
  assert.equal(getNextSecondTickDelayMs(1000250), 765)
  assert.equal(getNextSecondTickDelayMs(1000990), 25)
})

test('spotifyPreview helpers validate track IDs, extract preview URLs, and compute audio progress', () => {
  assert.equal(isValidSpotifyTrackId('48LSdWSZZA1Bh006PFDfdT'), true)
  assert.equal(isValidSpotifyTrackId('../bad?url=1'), false)
  assert.equal(isValidSpotifyTrackId('short'), false)

  const embedHtml =
    '<script id="__NEXT_DATA__">{"props":{"pageProps":{"state":{"data":{"entity":{"audioPreview":{"url":"https://p.scdn.co/mp3-preview/c7f08d0d1e67b0b9ebd481d9e6a765840156926f"}}}}}}}</script>'
  assert.equal(
    extractSpotifyEmbedPreviewUrl(embedHtml),
    'https://p.scdn.co/mp3-preview/c7f08d0d1e67b0b9ebd481d9e6a765840156926f',
  )
  assert.equal(
    extractSpotifyEmbedPreviewUrl('{"audioPreview":{"url":"http://insecure.example/x.mp3"}}'),
    null,
  )

  assert.equal(shouldUseLocalPreviewApi('localhost'), true)
  assert.equal(shouldUseLocalPreviewApi('slowfr.github.io'), false)
  assert.equal(shouldUseLocalPreviewApi(''), false)

  assert.equal(normalizeConfiguredPreviewEndpoint(undefined), null)
  assert.equal(normalizeConfiguredPreviewEndpoint('   '), null)
  assert.equal(normalizeConfiguredPreviewEndpoint('http://insecure.example/worker'), null)
  assert.equal(
    normalizeConfiguredPreviewEndpoint('http://localhost:8787/?unused=1#hash'),
    'http://localhost:8787/',
  )
  assert.equal(
    normalizeConfiguredPreviewEndpoint('https://spotify-preview.example.workers.dev?foo=bar'),
    'https://spotify-preview.example.workers.dev/',
  )

  const trackId = '7lT3OZsTIWXSYSwrb07Bqq'
  assert.equal(
    resolvePreviewRequestUrl(trackId, 'slowfr.github.io', 'https://spotify-preview.example.workers.dev'),
    `https://spotify-preview.example.workers.dev/?trackId=${trackId}`,
  )
  assert.equal(
    resolvePreviewRequestUrl(trackId, 'localhost', 'https://spotify-preview.example.workers.dev'),
    `https://spotify-preview.example.workers.dev/?trackId=${trackId}`,
  )
  assert.equal(
    resolvePreviewRequestUrl(trackId, 'slowfr.github.io', ''),
    null,
  )
  assert.equal(
    resolvePreviewRequestUrl(trackId, 'localhost', ''),
    `/api/spotify-preview?trackId=${trackId}`,
  )
  assert.equal(
    resolvePreviewRequestUrl('../bad', 'localhost', 'https://spotify-preview.example.workers.dev'),
    null,
  )

  assert.deepEqual(calculateAudioPreviewProgress(12, 29.7), {
    elapsedLabel: '0:12',
    durationLabel: '0:29',
    progressRatio: 12 / 29.7,
  })
  assert.deepEqual(calculateAudioPreviewProgress(0, Number.NaN), {
    elapsedLabel: '0:00',
    durationLabel: '0:30',
    progressRatio: 0,
  })

  // Vertical volume slider starts at 50% and maps top=100%, middle=50%, bottom=0%
  assert.equal(DEFAULT_PREVIEW_VOLUME, 0.5)
  assert.equal(clampPreviewVolume(1.4), 1)
  assert.equal(clampPreviewVolume(-0.2), 0)
  assert.equal(clampPreviewVolume(Number.NaN), 0.5)
  assert.equal(computeVerticalSliderVolume(100, 100, 80), 1)
  assert.equal(computeVerticalSliderVolume(140, 100, 80), 0.5)
  assert.equal(computeVerticalSliderVolume(180, 100, 80), 0)
  assert.equal(computeVerticalSliderVolume(220, 100, 80), 0)

  // Minimalist audio visualizer maps FFT bins into bounded [VISUALIZER_MIN_LEVEL..1] levels and decays smoothly
  const emptyBars = computeVisualizerBars(new Uint8Array(64))
  assert.equal(emptyBars.length, VISUALIZER_BAR_COUNT)
  assert.ok(emptyBars.every((level) => level === VISUALIZER_MIN_LEVEL))

  const bins = new Uint8Array(64)
  bins[1] = 240
  bins[2] = 220
  bins[18] = 140
  const activeBars = computeVisualizerBars(bins)
  assert.equal(activeBars.length, VISUALIZER_BAR_COUNT)
  assert.ok(activeBars[0] > 0.6)
  assert.ok(activeBars.every((level) => level >= VISUALIZER_MIN_LEVEL && level <= 1))

  const smoothedBars = computeVisualizerBars(new Uint8Array(64), VISUALIZER_BAR_COUNT, activeBars, 0.5)
  assert.ok(smoothedBars[0] < activeBars[0] && smoothedBars[0] > VISUALIZER_MIN_LEVEL)

  let decayed = activeBars
  for (let step = 0; step < 30; step += 1) {
    decayed = decayVisualizerBars(decayed)
  }
  assert.ok(decayed.every((level) => level === VISUALIZER_MIN_LEVEL))
})

test('viewsCounter helpers validate integer counts, format singular/plural labels, and guard sessionStorage', () => {
  assert.equal(parseSiteViewsCount({ count: 42 }), 42)
  assert.equal(parseSiteViewsCount({ count: 0 }), 0)
  assert.equal(parseSiteViewsCount({ count: -1 }), null)
  assert.equal(parseSiteViewsCount({ count: 12.5 }), null)
  assert.equal(parseSiteViewsCount({ count: '42' }), null)
  assert.equal(parseSiteViewsCount(null), null)

  assert.equal(formatViewsLabel(null), '— views')
  assert.equal(formatViewsLabel(1), '1 view')
  assert.equal(formatViewsLabel(1284), '1,284 views')

  const store = new Map<string, string>()
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val)
    },
  }
  assert.equal(hasRecordedViewInSession(mockStorage), false)
  markViewRecordedInSession(mockStorage)
  assert.equal(hasRecordedViewInSession(mockStorage), true)
  assert.equal(hasRecordedViewInSession(null), false)
})

test('galleryCarousel helpers wrap indices, format counters, compute neighbors, and threshold swipes', () => {
  assert.equal(wrapGalleryIndex(0, 7), 0)
  assert.equal(wrapGalleryIndex(7, 7), 0)
  assert.equal(wrapGalleryIndex(-1, 7), 6)
  assert.equal(wrapGalleryIndex(-8, 7), 6)
  assert.equal(wrapGalleryIndex(3, 0), 0)

  assert.equal(stepGalleryIndex(0, -1, 7), 6)
  assert.equal(stepGalleryIndex(6, 1, 7), 0)
  assert.equal(stepGalleryIndex(2, 3, 7), 5)
  assert.equal(stepGalleryIndex(2, 1, 0), 0)

  assert.equal(formatPhotoCounter(0, 7), '01 / 07')
  assert.equal(formatPhotoCounter(6, 7), '07 / 07')
  assert.equal(formatPhotoCounter(-1, 7), '07 / 07')
  assert.equal(formatPhotoCounter(9, 12), '10 / 12')
  assert.equal(formatPhotoCounter(0, 0), '00 / 00')

  assert.deepEqual(resolveCarouselAdjacentIndices(0, 7), { prev: 6, next: 1 })
  assert.deepEqual(resolveCarouselAdjacentIndices(6, 7), { prev: 5, next: 0 })
  assert.deepEqual(resolveCarouselAdjacentIndices(0, 1), { prev: 0, next: 0 })

  assert.equal(computeSwipeNavigationDelta(-60), 1)
  assert.equal(computeSwipeNavigationDelta(60), -1)
  assert.equal(computeSwipeNavigationDelta(-18), 0)
  assert.equal(computeSwipeNavigationDelta(Number.NaN), 0)
})

test('introLoader helpers provide bounded cutscene lines and exact morph geometry', () => {
  assert.ok(CUTSCENE_LINES.includes('this website looks better in a desktop environment'))
  assert.equal(pickCutsceneLine(CUTSCENE_LINES, 0), CUTSCENE_LINES[0])
  assert.equal(pickCutsceneLine(CUTSCENE_LINES, 0.9999), CUTSCENE_LINES[CUTSCENE_LINES.length - 1])
  assert.equal(pickCutsceneLine(CUTSCENE_LINES, -5), CUTSCENE_LINES[0])
  assert.equal(pickCutsceneLine(CUTSCENE_LINES, Number.NaN), CUTSCENE_LINES[0])
  assert.equal(pickCutsceneLine([]), '')

  // Center of top banner (left=70, top=40, w=1300, h=120) -> center (720, 100)
  // Hero wordmark (left=120, top=290, w=650, h=60) -> center (445, 320)
  const morph = computeWordmarkMorphTransform(
    { left: 70, top: 40, width: 1300, height: 120 },
    { left: 120, top: 290, width: 650, height: 60 },
  )
  assert.equal(morph.dx, -275)
  assert.equal(morph.dy, 220)
  assert.equal(morph.scale, 0.5)

  // Degenerate zero-width source clamps cleanly without division by zero
  const safe = computeWordmarkMorphTransform(
    { left: 0, top: 0, width: 0, height: 0 },
    { left: 100, top: 200, width: 300, height: 40 },
  )
  assert.ok(Number.isFinite(safe.dx) && Number.isFinite(safe.dy) && Number.isFinite(safe.scale))
})

test('asciiEyeShader renders monochrome glyph indices and shade levels across open, blink, and pupil zoom phases', () => {
  assert.equal(ASCII_EYE_RAMP.length, 70)
  const engine = createAsciiEyeShaderEngine({ cols: 60, rows: 22 })

  const openFrame = engine.renderFrame(1.45, 1 / 30)
  assert.equal(openFrame.glyphIndices.length, 60 * 22)
  assert.equal(openFrame.shades.length, 60 * 22)

  let openBrightCount = 0
  for (let i = 0; i < openFrame.glyphIndices.length; i += 1) {
    assert.ok(openFrame.glyphIndices[i] >= 0 && openFrame.glyphIndices[i] < ASCII_EYE_RAMP.length)
    assert.ok(openFrame.shades[i] >= 0 && openFrame.shades[i] < EYE_SHADE_LEVELS)
    if (openFrame.shades[i] >= 12) openBrightCount += 1
  }
  assert.ok(openBrightCount > 40, 'Expected visible sclera/iris highlights when eye is open')

  // Mid-blink peak closes eyelids sharply, reducing bright sclera area compared to open eye
  const blinkFrame = engine.renderFrame(EYE_SHADER_TIMING.blinkAt + 0.1, 1 / 30)
  let blinkBrightCount = 0
  for (let i = 0; i < blinkFrame.shades.length; i += 1) {
    if (blinkFrame.shades[i] >= 16) blinkBrightCount += 1
  }
  assert.ok(blinkBrightCount < openBrightCount)

  // Late zoom frame executes cleanly without NaN or out-of-range outputs
  const zoomFrame = engine.renderFrame(EYE_SHADER_TIMING.totalCutsceneSec - 0.1, 1 / 30)
  assert.equal(zoomFrame.glyphIndices.length, 60 * 22)
  assert.ok(zoomFrame.glyphIndices.some((g) => g > 0))
})

test('bootSequence helpers progress deterministically through kernel/systemd log, slowfr-os login, blackout, and handoff', () => {
  const timeline = createBootTimeline(42)
  assert.ok(timeline.logEntries.length >= 20)
  assert.ok(timeline.loginStartSec > 1 && timeline.loginStartSec < 3.5)
  assert.ok(timeline.blackoutStartSec > timeline.loginStartSec + 1.5)
  assert.ok(timeline.totalSec > timeline.blackoutStartSec)

  // Initial log phase starts with Linux kernel lines and ends scrolled near Graphical Interface target
  const startFrame = evaluateBootFrame(timeline, 0)
  assert.equal(startFrame.phase, 'log')
  assert.ok(startFrame.logLines.length >= 1)

  const midLogFrame = evaluateBootFrame(timeline, timeline.loginStartSec - 0.05)
  assert.equal(midLogFrame.phase, 'log')
  const renderedLogText = midLogFrame.logLines
    .map((segs) => segs.map((s) => s.text).join(''))
    .join('\n')
  assert.ok(renderedLogText.includes('[  OK  ]'))
  assert.ok(renderedLogText.includes('Graphical Interface'))

  // Login phase displays slowfr-os tty1, types vix2powered, prints MOTD, and runs launch command
  const loginEarly = evaluateBootFrame(timeline, timeline.loginStartSec + 0.05)
  assert.equal(loginEarly.phase, 'login')
  const earlyText = loginEarly.loginLines.map((l) => l.segments.map((s) => s.text).join('')).join('\n')
  assert.ok(earlyText.includes('slowfr-os 6.12 LTS slowfr tty1'))
  assert.ok(earlyText.includes('slowfr login: '))

  const loginLate = evaluateBootFrame(timeline, timeline.blackoutStartSec - 0.05)
  assert.equal(loginLate.phase, 'login')
  const lateText = loginLate.loginLines.map((l) => l.segments.map((s) => s.text).join('')).join('\n')
  assert.ok(lateText.includes('vix2powered@slowfr:~$ ./start-ui --cutscene'))

  // Immediate blackout clears all terminal lines right before cutscene starts
  const blackoutFrame = evaluateBootFrame(timeline, timeline.blackoutStartSec + 0.05)
  assert.equal(blackoutFrame.phase, 'blackout')
  assert.equal(blackoutFrame.logLines.length, 0)
  assert.equal(blackoutFrame.loginLines.length, 0)

  // Final handoff marks sequence done
  const doneFrame = evaluateBootFrame(timeline, timeline.totalSec)
  assert.equal(doneFrame.phase, 'done')
})

test('extractClockDigits and shouldReplayTelemetryOnIntroDone trigger replay strictly upon intro completion', () => {
  assert.deepEqual(extractClockDigits('09', '45', '12'), [0, 9, 4, 5, 1, 2])
  assert.deepEqual(extractClockDigits('23', '00', '07'), [2, 3, 0, 0, 0, 7])
  assert.deepEqual(extractClockDigits('', '', ''), [0, 0, 0, 0, 0, 0])

  assert.equal(shouldReplayTelemetryOnIntroDone('loading', 'morphing'), false)
  assert.equal(shouldReplayTelemetryOnIntroDone('loading', 'done'), true)
  assert.equal(shouldReplayTelemetryOnIntroDone('morphing', 'done'), true)
  assert.equal(shouldReplayTelemetryOnIntroDone('done', 'done'), false)

  assert.equal(ODOMETER_REEL_DIGITS.length, 40)
  assert.equal(REEL_STEP_PERCENT, 2.5)
  assert.equal(getCanonicalReelPercent(0), 0)
  assert.equal(getCanonicalReelPercent(4), -10)
  assert.equal(getCanonicalReelPercent(9), -22.5)

  // Settling from arbitrary spinning position always rolls strictly forward without overflowing -97.5%
  for (let current = 0; current >= -25; current -= 2.5) {
    for (let digit = 0; digit <= 9; digit += 1) {
      for (const extraCycles of [0, 1, 2]) {
        const settle = computeReelSettleTarget(current, digit, extraCycles)
        assert.ok(settle.fromYPercent <= 0 && settle.fromYPercent > -25)
        assert.ok(settle.targetYPercent < settle.fromYPercent)
        assert.ok(settle.targetYPercent >= -97.5)
        const landedStep = Math.round(Math.abs(settle.targetYPercent) / REEL_STEP_PERCENT)
        assert.equal(landedStep % 10, digit)
      }
    }
  }

  // Reel step heights quantize to multiples of 4px so digits and °C/°F align with zero subpixel drift
  assert.equal(computeSnapReelStepPx(30.39), 36)
  assert.equal(computeSnapReelStepPx(39.19), 44)
  assert.equal(computeSnapReelStepPx(17.94), 24)
  assert.equal(computeSnapReelStepPx(0), 32)
})

test('telemetryField pool splits ASCII eye glyphs, locks onto cluster outer perimeters, holds 5-8s, and expires cleanly', () => {
  // Density scales down cleanly from desktop to tablet, coarse-pointer tablet, and mobile
  const desktopCount = getEyeSplitParticleCount(1440, false)
  const tabletCount = getEyeSplitParticleCount(820, false)
  const coarseTabletCount = getEyeSplitParticleCount(820, true)
  const mobileCount = getEyeSplitParticleCount(390, true)
  assert.equal(desktopCount, 680)
  assert.equal(tabletCount, 380)
  assert.equal(coarseTabletCount, 280)
  assert.equal(mobileCount, 200)

  // Fallback and live eye frame sampling extract lit ASCII eye seeds with valid viewport coordinates
  const eyeSplit = buildFallbackAsciiEyeSplit(1440, 900)
  assert.ok(eyeSplit.seeds.length > 250, `Expected >250 lit eye seeds, got ${eyeSplit.seeds.length}`)
  for (const seed of eyeSplit.seeds) {
    assert.ok(seed.x >= 0 && seed.x <= 1440)
    assert.ok(seed.y >= 0 && seed.y <= 900)
    assert.ok(seed.charCode > 32)
  }

  // Direct frame sampler respects object-contain bounds
  const engine = createAsciiEyeShaderEngine({ cols: 70, rows: 26, cellWidth: 10, cellHeight: 16.5 })
  const frame = engine.renderFrame(1.4, 0)
  const sampled = sampleAsciiEyeSeedsFromFrame({
    cols: 70,
    rows: 26,
    cellWidth: 10,
    cellHeight: 16.5,
    glyphIndices: frame.glyphIndices,
    shades: frame.shades,
    rectLeft: 360,
    rectTop: 220,
    rectWidth: 720,
    rectHeight: 414,
  })
  assert.ok(sampled.seeds.length > 250)

  // Define realistic desktop telemetry clusters (weather, solar, clock, discord, spotify)
  const clusters: TelemetryClusterBox[] = [
    { id: 'weather-temp', left: 36, top: 82, right: 248, bottom: 170 },
    { id: 'weather-moon', left: 264, top: 86, right: 342, bottom: 168 },
    { id: 'weather-solar', left: 36, top: 184, right: 342, bottom: 238 },
    { id: 'clock', left: 1080, top: 82, right: 1404, bottom: 196 },
    { id: 'discord', left: 1080, top: 688, right: 1404, bottom: 752 },
    { id: 'spotify', left: 1080, top: 766, right: 1404, bottom: 846 },
  ]

  // Spawn burst directly from ASCII eye glyph coordinates
  const pool = createTelemetryParticlePool()
  const spawned = spawnEyeSplitBurst(pool, {
    width: 1440,
    height: 900,
    clusters,
    eyeSplit,
    isCoarsePointer: false,
    seed: 1337,
  })
  assert.equal(spawned, desktopCount)
  assert.equal(pool.activeCount, desktopCount)
  assert.equal(pool.lockedCount, 0)

  // Every particle begins with visible morphing ASCII glyph alpha, monochrome shadeIdx, and speck/dot radius
  let matchingGlyphCount = 0
  let fineDustCount = 0
  let dotCount = 0
  let darkShadeCount = 0
  let brightShadeCount = 0
  for (let i = 0; i < pool.capacity; i += 1) {
    if (pool.active[i] === 0) continue
    assert.ok(pool.glyphAlpha[i] > 0.25)
    assert.ok(pool.glyphCode[i] > 32)
    assert.ok(
      pool.radius[i] >= TELEMETRY_FIELD_CONFIG.SPECK_RADIUS_MIN_PX &&
        pool.radius[i] <= TELEMETRY_FIELD_CONFIG.SPECK_RADIUS_MAX_PX,
      `Expected dot/dust radius in [${TELEMETRY_FIELD_CONFIG.SPECK_RADIUS_MIN_PX}, ${TELEMETRY_FIELD_CONFIG.SPECK_RADIUS_MAX_PX}], got ${pool.radius[i]}`,
    )
    if (pool.radius[i] < 1.05) fineDustCount += 1
    else dotCount += 1
    assert.ok(pool.shadeIdx[i] < MONOCHROME_PARTICLE_SHADES.length)
    if (pool.shadeIdx[i] <= 1) darkShadeCount += 1
    if (pool.shadeIdx[i] >= 5) brightShadeCount += 1
    matchingGlyphCount += 1
  }
  assert.equal(matchingGlyphCount, desktopCount)
  assert.ok(fineDustCount > 150 && dotCount > 150)
  assert.ok(darkShadeCount > 50 && brightShadeCount > 150)

  // Every MONOCHROME_PARTICLE_SHADES entry stays neutral monochrome (no red streaks) from black to off-white
  for (const rgbStr of MONOCHROME_PARTICLE_SHADES) {
    const m = rgbStr.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/)
    assert.ok(m, `Expected rgb() string, got ${rgbStr}`)
    const r = Number(m[1])
    const g = Number(m[2])
    const b = Number(m[3])
    assert.ok(Math.abs(r - g) <= 2 && Math.abs(g - b) <= 6)
  }

  // Step 2.5s (150 frames at 60fps): slower readable flight reaches outer perimeters and locks cleanly
  for (let step = 0; step < 150; step += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 1440, 900)
  }
  assert.equal(pool.activeCount, desktopCount)
  assert.equal(pool.lockedCount, desktopCount)

  // After settling (step another 0.45s), particles sit strictly outside cluster interiors as monochrome specks/dots
  for (let step = 0; step < 27; step += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 1440, 900)
  }
  let alignedAxisCount = 0
  for (let i = 0; i < pool.capacity; i += 1) {
    if (pool.active[i] === 0) continue
    const box = clusters[pool.clusterIdx[i]]
    const { sdf } = computeBoxSignedDistance(
      pool.x[i],
      pool.y[i],
      box.left,
      box.top,
      box.right,
      box.bottom,
    )
    assert.ok(
      sdf >= 3.5 && sdf <= 24.5,
      `Expected border-locked SDF in [3.5, 24.5]px, got ${sdf.toFixed(2)} for ${box.id}`,
    )
    assert.ok(pool.glyphAlpha[i] === 0)
    assert.ok(pool.alpha[i] > 0.15)
    const tangentMag = Math.hypot(pool.tanX[i], pool.tanY[i])
    assert.ok(Math.abs(tangentMag - 1) < 0.15)
    if (Math.abs(pool.tanX[i]) > 0.96 || Math.abs(pool.tanY[i]) > 0.96) {
      alignedAxisCount += 1
    }
  }
  assert.ok(
    alignedAxisCount >= desktopCount * 0.8,
    `Expected >=80% straight-edge particles positioned along straight edge tangents, got ${alignedAxisCount}/${desktopCount}`,
  )

  // Longer persistence check: at 5.2s total elapsed, majority (>450) remain border-locked and visible
  for (let step = 0; step < 135; step += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 1440, 900)
  }
  assert.ok(
    pool.lockedCount > 450,
    `Expected >450 particles still border-locked at 5.2s, got ${pool.lockedCount}`,
  )

  // Continue through ~13s until every particle fades out and deactivates cleanly
  let remaining = pool.activeCount
  for (let step = 0; step < 520; step += 1) {
    remaining = stepTelemetryParticlePool(pool, clusters, 1 / 60, 1440, 900)
    if (remaining === 0) break
  }
  assert.equal(remaining, 0)
  assert.equal(pool.lockedCount, 0)

  // Mobile density + explicit clear check
  spawnEyeSplitBurst(pool, {
    width: 390,
    height: 844,
    clusters,
    eyeSplit: buildFallbackAsciiEyeSplit(390, 844),
    isCoarsePointer: true,
    seed: 7,
  })
  assert.equal(pool.activeCount, mobileCount)
  assert.equal(TELEMETRY_FIELD_CONFIG.POOL_CAPACITY, 760)
  clearTelemetryParticlePool(pool)
  assert.equal(pool.activeCount, 0)
  assert.equal(pool.lockedCount, 0)
})

test('telemetryField foreground color check rejects dark/transparent colors and dual-role burst forms hero copy cleanly without stroke bars before settling', () => {
  assert.equal(isReadableForegroundCssColor('#f4f4f0'), true)
  assert.equal(isReadableForegroundCssColor('rgb(244, 244, 240)'), true)
  assert.equal(isReadableForegroundCssColor('rgb(161, 161, 170)'), true)
  assert.equal(isReadableForegroundCssColor('#d71921'), true)
  assert.equal(isReadableForegroundCssColor('rgb(0, 0, 0)'), false)
  assert.equal(isReadableForegroundCssColor('#09090b'), false)
  assert.equal(isReadableForegroundCssColor('rgba(244, 244, 240, 0)'), false)

  const clusters: TelemetryClusterBox[] = [
    { id: 'weather-temp', left: 740, top: 240, right: 980, bottom: 340 },
    { id: 'clock', left: 1020, top: 360, right: 1300, bottom: 480 },
  ]

  const copyText = 'tech, gaming, music, photography I build PCs'
  const copyTargets: HeroCopyTarget[] = Array.from(copyText).map((ch, idx) => ({
    x: 140 + (idx % 28) * 12,
    y: 280 + Math.floor(idx / 28) * 28,
    w: 11,
    h: 20,
    charCode: ch.charCodeAt(0),
    kind: ch === ',' ? 1 : idx < 32 ? 0 : 2,
    isDisplay: idx < 32,
  }))
  const copyBox: TelemetryClusterBox = {
    id: 'hero-copy',
    left: 132,
    top: 266,
    right: 492,
    bottom: 332,
  }

  const pool = createTelemetryParticlePool()
  const eyeSplit = buildFallbackAsciiEyeSplit(1440, 900)
  const spawned = spawnEyeSplitBurst(pool, {
    width: 1440,
    height: 900,
    clusters,
    copyTargets,
    eyeSplit,
    seed: 99,
  })
  assert.equal(spawned, 680)
  const expectedCopyCount = Math.min(
    copyTargets.length,
    Math.round(680 * TELEMETRY_FIELD_CONFIG.COPY_SHARE),
  )
  assert.equal(pool.formedCount, expectedCopyCount)

  // Mid-flight at 0.55s (33 frames): copy-forming letters still gliding smoothly with zero line-bar alpha
  for (let s = 0; s < 33; s += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 1440, 900, copyBox)
  }
  let midFlightCount = 0
  for (let i = 0; i < pool.capacity; i += 1) {
    if (pool.active[i] === 0 || pool.role[i] !== 1) continue
    assert.equal(pool.alpha[i], 0)
    if (pool.locked[i] === 0) midFlightCount += 1
  }
  assert.ok(midFlightCount > expectedCopyCount * 0.85, 'Expected slower readable letter morph still in flight at 0.55s')

  // Step to 1.65s total (another 66 frames = 99 total): copy-forming particles finish cohesive arc aligned to target glyphs
  for (let s = 0; s < 66; s += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 1440, 900, copyBox)
  }
  let lockedCopyParticles = 0
  let maxCopyDist = 0
  let visibleGlyphsCount = 0
  for (let i = 0; i < pool.capacity; i += 1) {
    if (pool.active[i] === 0 || pool.role[i] !== 1) continue
    assert.equal(pool.locked[i], 1)
    lockedCopyParticles += 1
    const dist = Math.hypot(pool.x[i] - pool.targetX[i], pool.y[i] - pool.targetY[i])
    if (dist > maxCopyDist) maxCopyDist = dist
    assert.equal(pool.glyphScale[i], 1)
    assert.equal(pool.glyphAngle[i], 0)
    assert.equal(pool.glyphCode[i], pool.targetCharCode[i])
    assert.equal(pool.alpha[i], 0)
    if (pool.glyphAlpha[i] > 0.25) visibleGlyphsCount += 1
  }
  assert.equal(lockedCopyParticles, expectedCopyCount)
  assert.ok(visibleGlyphsCount >= expectedCopyCount * 0.85)
  assert.ok(maxCopyDist < 0.5, `Expected formed copy particles aligned at target, maxDist=${maxCopyDist.toFixed(2)}`)

  // Step to 2.95s total (another 78 frames): all copy-forming particles have faded smoothly to 0 and all telemetry specks are border-locked
  for (let s = 0; s < 78; s += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 1440, 900, copyBox)
  }
  assert.equal(pool.formedCount, 0)
  assert.equal(pool.lockedCount, spawned - expectedCopyCount)
})

test('validateSubmissionDraft enforces note & song rules, strips control bytes, and rejects unsafe links', () => {
  const shortNote = validateSubmissionDraft({ kind: 'note', message: ' a ' })
  assert.equal(shortNote.valid, false)

  const longNote = validateSubmissionDraft({
    kind: 'note',
    message: 'x'.repeat(SUBMISSION_LIMITS.noteMaxLength + 1),
  })
  assert.equal(longNote.valid, false)

  const validNote = validateSubmissionDraft({
    kind: 'note',
    message: '  hello\u0007   slowframes\n\n\n\nnight  ',
  })
  assert.equal(validNote.valid, true)
  assert.equal(validNote.data?.message, 'hello slowframes\n\nnight')

  const missingArtist = validateSubmissionDraft({
    kind: 'song',
    songTitle: 'Test Track',
    artist: '   ',
  })
  assert.equal(missingArtist.valid, false)

  const unsafeLink = validateSubmissionDraft({
    kind: 'song',
    songTitle: 'Test Track',
    artist: 'Artist',
    link: 'javascript:alert(1)',
  })
  assert.equal(unsafeLink.valid, false)

  const validSong = validateSubmissionDraft({
    kind: 'song',
    songTitle: '  Night   Drive ',
    artist: '  Artist   One ',
    message: 'cool bassline',
    link: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
  })
  assert.equal(validSong.valid, true)
  assert.equal(validSong.data?.songTitle, 'Night Drive')
  assert.equal(validSong.data?.artist, 'Artist One')
  assert.equal(validSong.data?.link, 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT')
})

test('Discord webhook validation, mention neutralization, endpoint routing, and pinning helpers behave safely', () => {
  assert.equal(
    isValidDiscordWebhookUrl('https://discord.com/api/webhooks/1234567890/abcDef_123'),
    true,
  )
  assert.equal(isValidDiscordWebhookUrl('http://discord.com/api/webhooks/1/a'), false)
  assert.equal(isValidDiscordWebhookUrl('https://evil.example/api/webhooks/1/a'), false)

  const payload = buildDiscordWebhookPayload({
    kind: 'note',
    message: 'ping @everyone and @here carefully',
    songTitle: null,
    artist: null,
    link: null,
  })
  assert.deepEqual(payload.allowed_mentions, { parse: [] })
  assert.equal(payload.content.includes('@everyone'), false)
  assert.equal(payload.content.includes('@here'), false)

  assert.equal(resolveSubmissionsRequestUrl('localhost'), '/api/submissions')
  assert.equal(
    resolveSubmissionsRequestUrl(
      'localhost',
      undefined,
      'https://preview-worker.example.workers.dev/',
    ),
    '/api/submissions',
  )
  assert.equal(
    resolveSubmissionsRequestUrl(
      'slowfr.github.io',
      undefined,
      'https://preview-worker.example.workers.dev/',
    ),
    'https://preview-worker.example.workers.dev/submissions',
  )
  assert.equal(resolveSubmissionsRequestUrl('localhost', '', ''), '/api/submissions')
  assert.equal(resolveSubmissionsRequestUrl('slowfr.github.io'), null)

  assert.equal(isAutoPinFlagEnabled(undefined), true)
  assert.equal(isAutoPinFlagEnabled(null), true)
  assert.equal(isAutoPinFlagEnabled(''), true)
  assert.equal(isAutoPinFlagEnabled('   '), true)
  assert.equal(isAutoPinFlagEnabled('false'), false)
  assert.equal(isAutoPinFlagEnabled('0'), false)
  assert.equal(isAutoPinFlagEnabled('OFF'), false)

  assert.equal(isSubmissionsRouteUnavailableStatus(404), true)
  assert.equal(isSubmissionsRouteUnavailableStatus(405), true)
  assert.equal(isSubmissionsRouteUnavailableStatus(400), false)
  assert.equal(isSubmissionsRouteUnavailableStatus(200), false)
  assert.equal(isSubmissionsRouteUnavailableStatus(502), false)

  const featured: PinnedSubmissionItem[] = [
    {
      id: 'f1',
      kind: 'note',
      message: 'starter note',
      songTitle: null,
      artist: null,
      link: null,
      featured: true,
      createdAtMs: 0,
    },
  ]
  const live: PinnedSubmissionItem[] = [
    {
      id: 'l1',
      kind: 'note',
      message: 'starter note',
      songTitle: null,
      artist: null,
      link: null,
      featured: false,
      createdAtMs: 100,
    },
    {
      id: 'l2',
      kind: 'song',
      message: 'night drive',
      songTitle: 'Track X',
      artist: 'Artist Y',
      link: null,
      featured: false,
      createdAtMs: 200,
    },
  ]
  const merged = mergePinnedSubmissions(live, featured, 4)
  assert.equal(merged.length, 2)
  assert.equal(merged[0]?.id, 'l1')
  assert.equal(merged[1]?.id, 'l2')

  const parsedDoc = parseFirestorePinnedDoc('doc1', {
    kind: 'note',
    message: 'valid pinned',
    pinned: true,
    createdAt: 1700000000000,
  })
  assert.equal(parsedDoc?.message, 'valid pinned')
  assert.equal(
    parseFirestorePinnedDoc('doc2', { kind: 'note', message: 'unpinned', pinned: false }),
    null,
  )
})

test('favoriteAudio and client route helpers handle sample WAV synthesis, URL safety, and static GH pages fallback', () => {
  assert.equal(isSafePlayableAudioUrl('https://cdn.example.com/track.mp3'), true)
  assert.equal(isSafePlayableAudioUrl('http://cdn.example.com/track.mp3'), false)

  const placeholderTarget = resolveSongPreviewTarget(
    { previewUrl: null, spotifyTrackId: null, isPlaceholder: true },
    'localhost',
  )
  assert.equal(placeholderTarget.useSampleAudio, true)

  const realTarget = resolveSongPreviewTarget(
    {
      previewUrl: 'https://p.scdn.co/mp3-preview/sample123',
      spotifyTrackId: null,
      isPlaceholder: false,
    },
    'localhost',
  )
  assert.equal(realTarget.directUrl, 'https://p.scdn.co/mp3-preview/sample123')
  assert.equal(realTarget.useSampleAudio, false)

  const wavBytes = buildAmbientPreviewWavBytes(0, 2, 8000)
  assert.equal(String.fromCharCode(...wavBytes.slice(0, 4)), 'RIFF')
  assert.equal(String.fromCharCode(...wavBytes.slice(8, 12)), 'WAVE')
  assert.equal(wavBytes.byteLength, 44 + 2 * 8000 * 2)

  assert.equal(resolveRouteFromLocation('/quotes', ''), 'quotes')
  assert.equal(resolveRouteFromLocation('/', '#/quotes'), 'quotes')
  assert.equal(resolveRouteFromLocation('/', ''), 'home')
  assert.deepEqual(buildRouteTarget('quotes', 'localhost'), {
    url: '/quotes',
    mode: 'path',
  })
  assert.deepEqual(buildRouteTarget('quotes', 'slowfr.github.io'), {
    url: '#/quotes',
    mode: 'hash',
  })
})

test('anchor navigation and sticky header track songs -> photos -> quotes -> notes order cleanly', () => {
  assert.equal(resolveAnchorSectionId('/', '#songs'), 'songs')
  assert.equal(resolveAnchorSectionId('/', '#photos'), 'photos')
  assert.equal(resolveAnchorSectionId('/', '#quotes'), 'quotes')
  assert.equal(resolveAnchorSectionId('/', '#notes'), 'notes')
  assert.equal(resolveAnchorSectionId('/quotes', ''), 'quotes')
  assert.equal(resolveAnchorSectionId('/', '#/quotes'), 'quotes')
  assert.equal(resolveAnchorSectionId('/', ''), null)

  assert.equal(resolveStickyHeaderHref('songs'), '#songs')
  assert.equal(resolveStickyHeaderHref('quotes'), '#quotes')
  assert.equal(resolveStickyHeaderHref('notes'), '#notes')

  const params = {
    viewportHeight: 900,
    scenesStart: 900,
    scenesEnd: 2100,
    songsTop: 2600,
    photosTop: 3800,
    quotesTop: 5000,
    notesTop: 6100,
    reducedMotion: false,
  }
  assert.equal(shouldClearAnchorHashOnLoad('#songs'), true)
  assert.equal(shouldClearAnchorHashOnLoad('#photos'), true)
  assert.equal(shouldClearAnchorHashOnLoad('#quotes'), true)
  assert.equal(shouldClearAnchorHashOnLoad('#notes'), true)
  assert.equal(shouldClearAnchorHashOnLoad(''), false)

  // triggerLine = scrollY + 378
  assert.equal(resolveStickyHeaderLabel({ ...params, scrollY: 2300 }), 'songs')
  assert.equal(resolveStickyHeaderLabel({ ...params, scrollY: 3500 }), 'photos')
  assert.equal(resolveStickyHeaderLabel({ ...params, scrollY: 4700 }), 'quotes')
  assert.equal(resolveStickyHeaderLabel({ ...params, scrollY: 5900 }), 'notes')
})

test('albumPalette derives readable cover gradients, splits top-3 podium from #4+ grid, and computes scrub/volume ratios', () => {
  // Pure pixel extractor computes true arithmetic average RGB across sampled pixels
  const rgba = new Uint8ClampedArray(64 * 4)
  for (let i = 0; i < 64; i += 1) {
    rgba[i * 4] = i < 48 ? 40 : 160
    rgba[i * 4 + 1] = i < 48 ? 100 : 80
    rgba[i * 4 + 2] = i < 48 ? 180 : 60
    rgba[i * 4 + 3] = 255
  }
  const avg = extractAverageColorFromRgbaPixels(rgba, 0)
  assert.equal(avg.r, 70)
  assert.equal(avg.g, 95)
  assert.equal(avg.b, 150)

  const palette = extractPaletteFromRgbaPixels(rgba, 0)
  assert.ok(palette.average.b > palette.average.r, 'Expected cool blue dominant average channel')

  const theme = buildSongCardTheme(palette)
  assert.ok(theme.gradientBackground.startsWith('linear-gradient(180deg, rgb('))
  assert.ok(theme.gradientBackground.includes('#000000 100%)'))
  assert.ok(theme.borderColor.startsWith('rgba('))

  const uri = buildPlaceholderCoverDataUri(0, getFallbackAlbumPalette(0))
  assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'))

  const split = splitPodiumAndRestSongs(FAVORITE_SONGS)
  assert.equal(split.first?.id, 'fav-01')
  assert.equal(split.second?.id, 'fav-02')
  assert.equal(split.third?.id, 'fav-03')
  assert.equal(split.rest.length, 3)
  assert.equal(split.rest[0]?.id, 'fav-04')
  assert.deepEqual(
    FAVORITE_SONGS.map((s) => [s.title, s.artist]),
    [
      ['Night , Blooming Jasmine .', 'fakemink'],
      ['addiction - Slowed', 'LONOWN, Asenssia'],
      ['Ready To Go', 'PureSnow'],
      ['REMIND ME', 'Chase Atlantic'],
      ['first love theory', 'usedcvnt'],
      ['143 ways to lose urself', 'usedcvnt'],
    ],
  )
  for (const song of FAVORITE_SONGS) {
    assert.equal(song.isPlaceholder, false)
    assert.ok(song.coverUrl?.startsWith('https://'))
    assert.ok(song.previewUrl?.startsWith('https://p.scdn.co/mp3-preview/'))
    assert.ok(isValidSpotifyTrackId(song.spotifyTrackId ?? ''))
    assert.ok(song.externalUrl?.startsWith('https://open.spotify.com/'))
  }

  assert.equal(computeHorizontalSliderRatio(150, 100, 200), 0.25)
  assert.equal(computeHorizontalSliderRatio(50, 100, 200), 0)
  assert.equal(computeHorizontalSliderRatio(400, 100, 200), 1)
  assert.equal(computeScrubTargetTimeSec(0.5, 28), 14)
  assert.equal(computeScrubTargetTimeSec(1.4, 30), 30)
})

test('squircle geometry generates continuous-curvature superellipse corners, safe bounds, and inset borders', () => {
  const points = sampleSquircleCorners({
    width: 340,
    height: 460,
    cornerExtent: 30,
    exponent: DEFAULT_SQUIRCLE_EXPONENT,
    stepsPerCorner: 14,
  })
  // 4 corners * 15 points per corner
  assert.equal(points.length, 60)

  // First corner starts flush on top edge (x = 340 - 30 = 310, y = 0) and arrives flush on right edge (x = 340, y = 30)
  assert.deepEqual(points[0], { x: 310, y: 0 })
  assert.deepEqual(points[14], { x: 340, y: 30 })

  // Continuous-curvature property: first step off straight edge hugs the edge (dy << dx),
  // eliminating the abrupt circular-arc tangent/curvature kink
  const dyStart = points[1].y - points[0].y
  const dxStart = points[1].x - points[0].x
  assert.ok(dxStart > 1.5 && dyStart < 0.15, `Expected gentle continuous lead-in, got dx=${dxStart}, dy=${dyStart}`)

  // Every sampled coordinate fits cleanly within [0..width, 0..height]
  for (const pt of points) {
    assert.ok(pt.x >= 0 && pt.x <= 340)
    assert.ok(pt.y >= 0 && pt.y <= 460)
  }

  // Inset path stays strictly inside outer bounds for anti-aliased stroke rendering
  const insetPoints = sampleSquircleCorners({
    width: 340,
    height: 460,
    cornerExtent: 30,
    inset: 0.75,
  })
  assert.ok(insetPoints.every((pt) => pt.x >= 0.75 && pt.x <= 339.25 && pt.y >= 0.75 && pt.y <= 459.25))

  // Oversized cornerExtent clamps cleanly to half of shortest edge
  const tinyPoints = sampleSquircleCorners({
    width: 40,
    height: 24,
    cornerExtent: 80,
  })
  assert.deepEqual(tinyPoints[0], { x: 28, y: 0 })

  const svgPath = buildSquircleSvgPath({ width: 340, height: 460, cornerExtent: 30 })
  assert.ok(svgPath.startsWith('M 310 0 L ') && svgPath.endsWith(' Z'))
  assert.equal(buildSquircleSvgPath({ width: 0, height: 100, cornerExtent: 20 }), '')
})

test('shouldEnableCursorInteractions enables hover physics only on fine-pointer non-touch desktop viewports', () => {
  assert.equal(
    shouldEnableCursorInteractions({
      hoverHover: true,
      pointerFine: true,
      coarseMatches: false,
      maxTouchPoints: 0,
      viewportWidth: 1440,
    }),
    true,
  )
  assert.equal(
    shouldEnableCursorInteractions({
      hoverHover: true,
      pointerFine: true,
      coarseMatches: false,
      maxTouchPoints: 0,
      viewportWidth: 1096,
    }),
    true,
  )

  // Disabled on phone (390px) and tablet (820px) viewports even without touch capabilities
  assert.equal(
    shouldEnableCursorInteractions({
      hoverHover: true,
      pointerFine: true,
      coarseMatches: false,
      maxTouchPoints: 0,
      viewportWidth: 390,
    }),
    false,
  )
  assert.equal(
    shouldEnableCursorInteractions({
      hoverHover: true,
      pointerFine: true,
      coarseMatches: false,
      maxTouchPoints: 0,
      viewportWidth: 820,
    }),
    false,
  )

  // Disabled on touch / coarse-pointer devices regardless of viewport width
  assert.equal(
    shouldEnableCursorInteractions({
      hoverHover: false,
      pointerFine: false,
      coarseMatches: true,
      maxTouchPoints: 5,
      viewportWidth: 1280,
    }),
    false,
  )
  assert.equal(
    shouldEnableCursorInteractions({
      hoverHover: true,
      pointerFine: true,
      coarseMatches: false,
      maxTouchPoints: 10,
      viewportWidth: 1366,
    }),
    false,
  )
})

test('mobile hero description morph allocates 1:1 glyphs with zero dropped characters and settles coherently', () => {
  const fullHeroText =
    'tech, gaming, music, photography I build PCs, always messing around with AI to make cool stuff, and barely ever leave the house. Mostly online, playing games, or stepping out only when something looks worth taking a photo of.'
  const nonWsChars = Array.from(fullHeroText).filter((ch) => ch.trim().length > 0)
  const copyTargets: HeroCopyTarget[] = nonWsChars.map((ch, idx) => ({
    x: 24 + (idx % 28) * 11,
    y: 260 + Math.floor(idx / 28) * 26,
    w: 10,
    h: 19,
    charCode: ch.charCodeAt(0),
    kind: ch === ',' ? 1 : idx < 28 ? 0 : 2,
    isDisplay: idx < 28,
  }))
  const clusters: TelemetryClusterBox[] = [
    { id: 'weather-temp', left: 24, top: 470, right: 366, bottom: 560 },
    { id: 'clock', left: 24, top: 576, right: 366, bottom: 644 },
  ]
  const copyBox: TelemetryClusterBox = {
    id: 'hero-copy',
    left: 20,
    top: 246,
    right: 360,
    bottom: 430,
  }

  const pool = createTelemetryParticlePool()
  const spawned = spawnEyeSplitBurst(pool, {
    width: 390,
    height: 844,
    clusters,
    copyTargets,
    eyeSplit: buildFallbackAsciiEyeSplit(390, 844),
    isCoarsePointer: true,
    seed: 2026,
  })

  // Every single character in the description block gets its own particle (no skipped-char holes)
  assert.equal(pool.formedCount, copyTargets.length)
  assert.ok(spawned >= copyTargets.length + 110)

  const seenIndices = new Set<number>()
  for (let i = 0; i < pool.capacity; i += 1) {
    if (pool.active[i] === 1 && pool.role[i] === 1) {
      seenIndices.add(Math.round(pool.targetX[i] * 1000) + Math.round(pool.targetY[i] * 100000))
      assert.ok(Math.abs(pool.curveOffset[i]) <= 2.51)
    }
  }
  assert.equal(seenIndices.size, copyTargets.length)

  // At 0.75s (45 frames @ 60fps), lines settle vertically ahead of final horizontal slot lock (no scattered line fragments)
  for (let s = 0; s < 45; s += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 390, 844, copyBox)
  }
  let maxLateMidYDrift = 0
  for (let i = 0; i < pool.capacity; i += 1) {
    if (pool.active[i] === 0 || pool.role[i] !== 1) continue
    const dy = Math.abs(pool.y[i] - pool.targetY[i])
    if (dy > maxLateMidYDrift) maxLateMidYDrift = dy
  }
  assert.ok(maxLateMidYDrift < 1.75, `Expected tight vertical line settle at 0.75s, got max dy=${maxLateMidYDrift.toFixed(2)}`)

  // After 1.08s (65 total frames @ 60fps), every mobile copy character is locked cleanly onto its exact slot
  for (let s = 0; s < 20; s += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 390, 844, copyBox)
  }
  for (let i = 0; i < pool.capacity; i += 1) {
    if (pool.active[i] === 0 || pool.role[i] !== 1) continue
    assert.equal(pool.locked[i], 1)
    assert.equal(pool.glyphCode[i], pool.targetCharCode[i])
    assert.ok(Math.hypot(pool.x[i] - pool.targetX[i], pool.y[i] - pool.targetY[i]) < 0.25)
  }

  // After 1.53s (92 total frames), mobile canvas copy finishes crossfading out without lingering double-bold overlap
  for (let s = 0; s < 27; s += 1) {
    stepTelemetryParticlePool(pool, clusters, 1 / 60, 390, 844, copyBox)
  }
  assert.equal(pool.formedCount, 0)
})

test('pressureText splits words cleanly, morphs variable weight/width under cursor, and pushes neighbors outward cleanly', () => {
  const words = splitQuoteWords('  stay   curious  ')
  assert.deepEqual(words, [
    { word: 'stay', chars: ['s', 't', 'a', 'y'], trailingSpace: true },
    { word: 'curious', chars: ['c', 'u', 'r', 'i', 'o', 'u', 's'], trailingSpace: false },
  ])

  assert.equal(
    formatQuoteVariationSettings(200, 76, 40),
    '"wght" 200.0, "wdth" 76.0, "opsz" 40.0',
  )

  const pointerX = 200
  const pointerY = 48
  const chars = [
    { cx: pointerX - 54, cy: pointerY, width: 18 },
    { cx: pointerX - 36, cy: pointerY, width: 18 },
    { cx: pointerX - 18, cy: pointerY, width: 18 },
    { cx: pointerX, cy: pointerY, width: 18 },
    { cx: pointerX + 18, cy: pointerY, width: 18 },
    { cx: pointerX + 36, cy: pointerY, width: 18 },
    { cx: pointerX + 54, cy: pointerY, width: 18 },
    // Far away on another line
    { cx: pointerX, cy: pointerY + 120, width: 18 },
  ]

  // Zero hoverBlend returns exact thin-weight rest variation settings and zero shift
  const restFrame = computePressureFrame(chars, pointerX, pointerY, 0)
  assert.equal(restFrame.length, chars.length)
  assert.equal(restFrame[3]?.tx, 0)
  assert.equal(restFrame[3]?.wght, PRESSURE_TEXT_CONFIG.restWeight)
  assert.equal(restFrame[3]?.wdth, PRESSURE_TEXT_CONFIG.restWidth)
  assert.equal(restFrame[3]?.intensity, 0)

  // Active hover: center character morphs to bold + widest axis with zero horizontal push
  const active = computePressureFrame(chars, pointerX, pointerY, 1)
  const center = active[3]!
  assert.equal(center.tx, 0)
  assert.equal(center.wght, PRESSURE_TEXT_CONFIG.activeWeight)
  assert.equal(center.wdth, PRESSURE_TEXT_CONFIG.activeWidth)
  assert.equal(center.intensity, 1)

  // Symmetric outward push on left vs right neighbors and monotonic expansion clearance
  const leftNear = active[2]!
  const rightNear = active[4]!
  const leftMid = active[1]!
  const rightMid = active[5]!
  assert.ok(leftNear.tx < -3, `Expected left neighbor pushed outward, got ${leftNear.tx}`)
  assert.ok(rightNear.tx > 3, `Expected right neighbor pushed outward, got ${rightNear.tx}`)
  assert.ok(Math.abs(leftNear.tx + rightNear.tx) < 1e-6)
  assert.ok(Math.abs(leftMid.tx + rightMid.tx) < 1e-6)
  assert.ok(rightMid.tx > rightNear.tx, 'Outer neighbor clears cumulative widened glyph growth')
  assert.ok(rightNear.wght > PRESSURE_TEXT_CONFIG.restWeight && rightNear.wght < PRESSURE_TEXT_CONFIG.activeWeight)
  assert.ok(rightNear.wdth > PRESSURE_TEXT_CONFIG.restWidth && rightNear.wdth < PRESSURE_TEXT_CONFIG.activeWidth)

  // Adjacent widened letters maintain safe visual gap >= restWidth + extra expansion clearance
  const centerHalfGain =
    0.5 * (18 * PRESSURE_TEXT_CONFIG.widthExpandRatio + PRESSURE_TEXT_CONFIG.minStrokeGainPx) * center.intensity
  const rightNearHalfGain =
    0.5 * (18 * PRESSURE_TEXT_CONFIG.widthExpandRatio + PRESSURE_TEXT_CONFIG.minStrokeGainPx) * rightNear.intensity
  const centerToRightGap = chars[4]!.cx + rightNear.tx - chars[3]!.cx
  assert.ok(centerToRightGap >= 18 + centerHalfGain + rightNearHalfGain)

  // Outer-band characters (0.70..0.90 * radius) never compress into each other before the bell boundary
  const outerBandChars = Array.from({ length: 8 }, (_, idx) => ({
    cx: pointerX + idx * 18,
    cy: pointerY,
    width: 18,
  }))
  const outerBandFrame = computePressureFrame(outerBandChars, pointerX, pointerY, 1)
  for (let k = 1; k < outerBandChars.length; k += 1) {
    const prev = outerBandFrame[k - 1]!
    const curr = outerBandFrame[k]!
    const prevHalfGain =
      0.5 * (18 * PRESSURE_TEXT_CONFIG.widthExpandRatio + PRESSURE_TEXT_CONFIG.minStrokeGainPx) * prev.intensity
    const currHalfGain =
      0.5 * (18 * PRESSURE_TEXT_CONFIG.widthExpandRatio + PRESSURE_TEXT_CONFIG.minStrokeGainPx) * curr.intensity
    const spacing = outerBandChars[k]!.cx + curr.tx - (outerBandChars[k - 1]!.cx + prev.tx)
    assert.ok(
      spacing >= 18 + prevHalfGain + currHalfGain - 0.05,
      `Expected non-compressed outer-band spacing at k=${k}, got ${spacing.toFixed(2)}`,
    )
  }

  // Distant second-line character remains unaffected
  const farLine = active[7]!
  assert.equal(farLine.tx, 0)
  assert.equal(farLine.wght, PRESSURE_TEXT_CONFIG.restWeight)
  assert.equal(farLine.wdth, PRESSURE_TEXT_CONFIG.restWidth)

  // Per-character spring/lerp damping interpolates smoothly across frames instead of snapping in 1 tick
  const springs = createCharSpringStates(chars.length)
  const firstStepSettled = stepPressureSprings(springs, active, 1 / 60)
  assert.equal(firstStepSettled, false)
  assert.ok(
    springs[4]!.tx > 0 && springs[4]!.tx < rightNear.tx * 0.5,
    `Expected smooth spring ramp on first frame, got ${springs[4]!.tx}`,
  )
  assert.ok(
    springs[3]!.wght > PRESSURE_TEXT_CONFIG.restWeight &&
      springs[3]!.wght < PRESSURE_TEXT_CONFIG.activeWeight * 0.7,
    `Expected smooth lerp on wght on first frame, got ${springs[3]!.wght}`,
  )

  let settledOnTarget = false
  for (let frame = 0; frame < 90; frame += 1) {
    if (stepPressureSprings(springs, active, 1 / 60)) {
      settledOnTarget = true
      break
    }
  }
  assert.equal(settledOnTarget, true)
  assert.ok(Math.abs(springs[4]!.tx - rightNear.tx) < 0.05)
  assert.ok(Math.abs(springs[3]!.wght - PRESSURE_TEXT_CONFIG.activeWeight) < 1)

  // Releasing back to rest smoothly decays without snapping
  const restTargets = computePressureFrame(chars, pointerX, pointerY, 0)
  const releaseFirstSettled = stepPressureSprings(springs, restTargets, 1 / 60)
  assert.equal(releaseFirstSettled, false)
  assert.ok(springs[4]!.tx > 0.5 && springs[4]!.tx < rightNear.tx)

  let settledOnRest = false
  for (let frame = 0; frame < 90; frame += 1) {
    if (stepPressureSprings(springs, restTargets, 1 / 60)) {
      settledOnRest = true
      break
    }
  }
  assert.equal(settledOnRest, true)
  assert.equal(springs[4]!.tx, 0)
  assert.equal(springs[3]!.wght, PRESSURE_TEXT_CONFIG.restWeight)

  // Zero-allocation computePressureTargetsInto produces exact parity with computePressureFrame
  const outTargets = createPressureTargetArray(chars.length)
  const scratch = createPressureScratch(chars.length)
  computePressureTargetsInto(chars, pointerX, pointerY, 1, outTargets, scratch)
  assert.deepEqual(outTargets, active)

  // Dual-layer GPU visuals map rest (0) -> early (0.25) -> mid (0.5) -> peak (1) cleanly without inner-stroke ghosting
  const restVis = computePressureLayerVisuals(0)
  assert.equal(restVis.baseOpacity, 1)
  assert.equal(restVis.accentOpacity, 0)
  assert.equal(restVis.baseScaleX, 1)

  const earlyVis = computePressureLayerVisuals(0.25)
  assert.ok(earlyVis.baseOpacity > 0.4 && earlyVis.baseOpacity < 0.55)
  assert.ok(earlyVis.accentOpacity > 0.4 && earlyVis.accentOpacity < 0.55)
  assert.ok(earlyVis.baseScaleX > 1 && earlyVis.accentScaleX < 1)

  const midVis = computePressureLayerVisuals(0.5)
  assert.equal(midVis.baseOpacity, 0)
  assert.ok(midVis.accentOpacity > 0.65 && midVis.accentOpacity < 0.85)

  const peakVis = computePressureLayerVisuals(1)
  assert.equal(peakVis.baseOpacity, 0)
  assert.equal(peakVis.accentOpacity, 1)
  assert.equal(peakVis.accentScaleX, 1)

  // Quotes collection and inverse length-to-display scaling
  assert.equal(QUOTES.length, 4)
  assert.deepEqual(
    QUOTES.map((q) => [q.text, q.attribution]),
    [
      ['All is number.', 'Pythagorean philosophy'],
      ['I think, therefore I am.', 'René Descartes'],
      ["The more I learn, the more I realize how much I don't know.", 'commonly attributed to Einstein'],
      ['You cannot step into the same river twice.', 'Heraclitus'],
    ],
  )

  const t14 = computeQuoteDisplayTypography(QUOTES[0]!.text)
  const t24 = computeQuoteDisplayTypography(QUOTES[1]!.text)
  const t42 = computeQuoteDisplayTypography(QUOTES[3]!.text)
  const t59 = computeQuoteDisplayTypography(QUOTES[2]!.text)
  assert.ok(t14.maxRem > t24.maxRem && t24.maxRem > t42.maxRem && t42.maxRem > t59.maxRem)
  assert.ok(t14.minRem > t24.minRem && t24.minRem > t42.minRem && t42.minRem > t59.minRem)
  assert.ok(t14.lineHeight < t59.lineHeight)
  assert.ok(t14.maxRem >= 7.5 && t59.maxRem >= 3.8)
  assert.ok(t14.minRem >= 3.4 && t59.minRem >= 1.9)

  // Oversized display quotes scale spatial pressure radius/push cleanly without clamping early at 160px
  const largeCfg = scalePressureConfigForFontSize(160)
  const midLargeCfg = scalePressureConfigForFontSize(96)
  assert.ok(largeCfg.radiusPx > midLargeCfg.radiusPx)
  assert.ok(largeCfg.extraPushXPx > PRESSURE_TEXT_CONFIG.extraPushXPx * 3.5)
  assert.equal(largeCfg.restWeight, PRESSURE_TEXT_CONFIG.restWeight)
  assert.equal(largeCfg.activeWeight, PRESSURE_TEXT_CONFIG.activeWeight)
  assert.equal(largeCfg.springStiffness, PRESSURE_TEXT_CONFIG.springStiffness)
})







