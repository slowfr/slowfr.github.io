export const ASCII_EYE_RAMP =
  " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"

const NR = ASCII_EYE_RAMP.length - 1
const CHAR_INDEX = new Map<string, number>()
for (let i = 0; i < ASCII_EYE_RAMP.length; i += 1) {
  CHAR_INDEX.set(ASCII_EYE_RAMP[i], i)
}

export const EYE_SHADER_TIMING = {
  openStart: 0.08,
  openDuration: 1.05,
  blinkAt: 1.85,
  blinkDuration: 0.34,
  zoomStart: 2.35,
  zoomDuration: 1.55,
  zoomEnd: 3.4,
  totalCutsceneSec: 3.6,
} as const

export const EYE_SHADE_LEVELS = 24

const WO = 0.78
const HU = 0.30
const HL = 0.20
const RI = 0.27
const RP0 = 0.098
const SS = 2
const NA = 2048
const NS = 320

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

function ease(t: number): number {
  const c = clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}

function mix(a: number, b: number, k: number): number {
  return a + (b - a) * k
}

function createPrng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function normalizeArray(arr: Float32Array, k = 4.0): Float32Array {
  const n = arr.length
  let sum = 0
  for (let i = 0; i < n; i += 1) sum += arr[i]
  const mean = sum / Math.max(1, n)

  let varSum = 0
  for (let i = 0; i < n; i += 1) {
    const d = arr[i] - mean
    varSum += d * d
  }
  const std = Math.sqrt(varSum / Math.max(1, n)) * k + 1e-9

  const out = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    out[i] = clamp(0.5 + (arr[i] - mean) / std, 0, 1)
  }
  return out
}

function upsampleGrid2d(
  base: Float32Array,
  gridSize: number,
  outSize: number,
): Float32Array {
  const temp = new Float32Array(gridSize * outSize)
  const out = new Float32Array(outSize * outSize)

  for (let c = 0; c < outSize; c += 1) {
    const idx = (c * gridSize) / outSize
    const i0 = Math.floor(idx) % gridSize
    const i1 = (i0 + 1) % gridSize
    const frac = idx - Math.floor(idx)
    const f = frac * frac * (3 - 2 * frac)
    for (let r = 0; r < gridSize; r += 1) {
      temp[r * outSize + c] =
        base[r * gridSize + i0] * (1 - f) + base[r * gridSize + i1] * f
    }
  }

  for (let r = 0; r < outSize; r += 1) {
    const idx = (r * gridSize) / outSize
    const j0 = Math.floor(idx) % gridSize
    const j1 = (j0 + 1) % gridSize
    const frac = idx - Math.floor(idx)
    const f = frac * frac * (3 - 2 * frac)
    const rowOut = r * outSize
    const row0 = j0 * outSize
    const row1 = j1 * outSize
    for (let c = 0; c < outSize; c += 1) {
      out[rowOut + c] = temp[row0 + c] * (1 - f) + temp[row1 + c] * f
    }
  }

  return out
}

function buildTex2d(
  size: number,
  grids: readonly number[],
  rand: () => number,
): Float32Array {
  const out = new Float32Array(size * size)
  let amp = 1.0
  for (const g of grids) {
    const base = new Float32Array(g * g)
    for (let i = 0; i < base.length; i += 1) base[i] = rand()
    const up = upsampleGrid2d(base, g, size)
    for (let i = 0; i < out.length; i += 1) {
      out[i] += amp * up[i]
    }
    amp *= 0.55
  }
  return normalizeArray(out, 4.0)
}

function buildNoise1d(len: number, grid: number, rand: () => number): Float32Array {
  const base = new Float32Array(grid)
  for (let i = 0; i < grid; i += 1) base[i] = rand()
  const out = new Float32Array(len)
  for (let i = 0; i < len; i += 1) {
    const idx = (i * grid) / len
    const i0 = Math.floor(idx) % grid
    const i1 = (i0 + 1) % grid
    const frac = idx - Math.floor(idx)
    const f = frac * frac * (3 - 2 * frac)
    out[i] = base[i0] * (1 - f) + base[i1] * f
  }
  return out
}

function sampleBilinear(
  tex: Float32Array,
  size: number,
  u: number,
  v: number,
): number {
  const u0 = Math.floor(u)
  const v0 = Math.floor(v)
  const fu = u - u0
  const fv = v - v0
  const i0 = ((u0 % size) + size) % size
  const j0 = ((v0 % size) + size) % size
  const i1 = (i0 + 1) % size
  const j1 = (j0 + 1) % size
  const top = tex[j0 * size + i0] * (1 - fu) + tex[j0 * size + i1] * fu
  const bot = tex[j1 * size + i0] * (1 - fu) + tex[j1 * size + i1] * fu
  return top * (1 - fv) + bot * fv
}

function blinkCurve(t: number): number {
  const d = t - EYE_SHADER_TIMING.blinkAt
  if (d < 0 || d > EYE_SHADER_TIMING.blinkDuration) return 0
  if (d < 0.085) return ease(d / 0.085)
  if (d < 0.125) return 1
  return 1 - ease((d - 0.125) / (EYE_SHADER_TIMING.blinkDuration - 0.125))
}

function lidOpenAmount(t: number): number {
  const k = ease((t - EYE_SHADER_TIMING.openStart) / EYE_SHADER_TIMING.openDuration)
  const withBounce = Math.min(1, k * (1 + 0.035 * Math.sin(Math.PI * k)))
  return withBounce * (1 - 0.985 * blinkCurve(t))
}

function lidEdgesScalar(u0: number, ou: number): { vu: number; vl: number; cl: number } {
  const s = u0 / WO
  const wu = s < -0.12 ? 0.88 : 1.12
  const cu = Math.pow(Math.max(0, 1 - Math.pow((s + 0.12) / wu, 2)), 0.8)
  const cl = Math.pow(Math.max(0, 1 - Math.pow(s - 0.08, 2)), 0.9)
  const vc = 0.03 * cl
  const vl = vc + (HL * cl - vc) * (0.35 + 0.65 * ou)
  const vu = vl + (-HU * cu - vl) * ou
  return { vu, vl, cl }
}

export interface EyeShaderConfig {
  cols: number
  rows: number
  cellWidth?: number
  cellHeight?: number
}

export interface EyeShaderFrame {
  cols: number
  rows: number
  glyphIndices: Uint8Array
  shades: Uint8Array
}

export interface AsciiEyeShaderEngine {
  renderFrame: (tSec: number, dtSec?: number) => EyeShaderFrame
  reset: () => void
}

interface LashSeed {
  s0: number
  lengthFactor: number
}

const GAZE_KEYFRAMES: readonly [number, number, number][] = [
  [0.0, 0.0, 0.0],
  [0.85, -0.038, -0.008],
  [1.35, 0.036, 0.01],
  [1.72, 0.0, 0.0],
  [2.35, -0.012, 0.005],
  [3.0, 0.0, 0.0],
]

export function createAsciiEyeShaderEngine({
  cols,
  rows,
  cellWidth = 10,
  cellHeight = 16.5,
}: EyeShaderConfig): AsciiEyeShaderEngine {
  const rand = createPrng(5)
  const lashRand = createPrng(21)
  const starRand = createPrng(17)

  const texSize = 256
  const twSize = 128
  const TS = buildTex2d(texSize, [6, 20, 64], rand)
  const TV2 = buildTex2d(texSize, [3, 7, 16], rand)
  for (let i = 0; i < TV2.length; i += 1) {
    TV2[i] = 1 - Math.abs(2 * TV2[i] - 1)
  }
  const TW = new Float32Array(twSize * twSize)
  for (let i = 0; i < TW.length; i += 1) TW[i] = rand()

  const a1Raw = new Float32Array(NA)
  const a2Raw = new Float32Array(NA)
  const n1 = buildNoise1d(NA, 450, rand)
  const n2 = buildNoise1d(NA, 150, rand)
  const n3 = buildNoise1d(NA, 60, rand)
  const n4 = buildNoise1d(NA, 350, rand)
  const n5 = buildNoise1d(NA, 100, rand)
  const n6 = buildNoise1d(NA, 40, rand)
  for (let i = 0; i < NA; i += 1) {
    a1Raw[i] = 0.5 * n1[i] + 0.3 * n2[i] + 0.2 * n3[i]
    a2Raw[i] = 0.5 * n4[i] + 0.3 * n5[i] + 0.2 * n6[i]
  }
  const A1 = normalizeArray(a1Raw, 3.0)
  const A2 = normalizeArray(a2Raw, 3.0)
  const A3 = normalizeArray(buildNoise1d(NA, 13, rand), 3.0)
  const A4 = normalizeArray(buildNoise1d(NA, 48, rand), 3.0)

  const upperLashes: LashSeed[] = []
  const nUp = 44
  for (let i = 0; i < nUp; i += 1) {
    upperLashes.push({
      s0: -0.92 + (1.84 * i) / (nUp - 1),
      lengthFactor: 0.92 + 0.16 * lashRand(),
    })
  }

  const lowerLashes: LashSeed[] = []
  const nLo = 20
  for (let i = 0; i < nLo; i += 1) {
    lowerLashes.push({
      s0: -0.70 + (1.40 * i) / (nLo - 1),
      lengthFactor: 0.9 + 0.2 * lashRand(),
    })
  }

  const SX = new Float32Array(NS)
  const SY = new Float32Array(NS)
  const SD = new Float32Array(NS)
  const SB = new Float32Array(NS)
  const SPH = new Float32Array(NS)
  const SF = new Float32Array(NS)

  const seedStars = () => {
    for (let i = 0; i < NS; i += 1) {
      SX[i] = starRand() * 2 - 1
      SY[i] = starRand() * 2 - 1
      SD[i] = 0.08 + starRand() * 0.92
      SB[i] = 0.18 + 0.82 * Math.pow(starRand(), 3.2)
      SPH[i] = starRand() * Math.PI * 2
      SF[i] = 1.0 + starRand() * 2.5
    }
  }
  seedStars()

  const GW = cols * SS
  const GH = rows * SS
  const W = cols * cellWidth
  const H = rows * cellHeight

  const X = new Float32Array(GW)
  const Y = new Float32Array(GH)
  for (let c = 0; c < GW; c += 1) {
    const xs = (c + 0.5) * (cellWidth / SS)
    X[c] = (xs - W / 2) / H
  }
  for (let r = 0; r < GH; r += 1) {
    const ys = (r + 0.5) * (cellHeight / SS)
    Y[r] = (ys - H / 2) / H
  }

  const RSC = new Float32Array(rows * cols)
  const EDGE_FADE = new Float32Array(rows * cols)
  const HSC = new Float32Array(rows * cols)
  const halfW = (W / 2) / H
  const halfH = 0.5
  for (let r = 0; r < rows; r += 1) {
    const cy = ((r + 0.5) * cellHeight - H / 2) / H
    const ey = cy / halfH
    for (let c = 0; c < cols; c += 1) {
      const cx = ((c + 0.5) * cellWidth - W / 2) / H
      const ex = cx / halfW
      const idx = r * cols + c
      RSC[idx] = Math.hypot(cx, cy)
      EDGE_FADE[idx] = 1 - smoothstep(0.58, 0.99, Math.hypot(ex, ey))
      const h = ((r * 73856093) ^ (c * 19349663) ^ 0x5bd1e995) >>> 0
      HSC[idx] = (h % 1009) / 1009
    }
  }

  // Subpixel monochrome image + pupil mask + radial screen distance
  const subLum = new Float32Array(GH * GW)
  const subPm = new Float32Array(GH * GW)
  const bloomBuf = new Float32Array(GH * GW)
  const cellLum = new Float32Array(rows * cols)
  const pmCell = new Float32Array(rows * cols)
  const vigCell = new Float32Array(rows * cols)
  const glyphIndices = new Uint8Array(rows * cols)
  const shades = new Uint8Array(rows * cols)

  const computeGaze = (t: number): [number, number] => {
    let prev = GAZE_KEYFRAMES[0]
    let cur = GAZE_KEYFRAMES[0]
    for (let i = 0; i < GAZE_KEYFRAMES.length; i += 1) {
      const kf = GAZE_KEYFRAMES[i]
      if (kf[0] <= t) {
        prev = cur
        cur = kf
      } else {
        break
      }
    }
    const k = ease((t - cur[0]) / 0.09)
    let gx = prev[1] + (cur[1] - prev[1]) * k + 0.003 * Math.sin(t * 1.3)
    let gy = prev[2] + (cur[2] - prev[2]) * k + 0.002 * Math.sin(t * 1.1 + 1)
    const amp = 1 - ease((t - EYE_SHADER_TIMING.zoomStart) / 1.2)
    gy -= 0.03 * blinkCurve(t)
    return [gx * amp, gy * amp]
  }

  const pickLashChar = (angle: number): number => {
    const deg = ((Math.atan2(-Math.sin(angle), Math.cos(angle)) * 180) / Math.PI + 360) % 180
    if (deg < 25 || deg >= 155) return CHAR_INDEX.get('-') ?? 22
    if (deg < 70) return CHAR_INDEX.get('/') ?? 32
    if (deg < 110) return CHAR_INDEX.get('|') ?? 30
    return CHAR_INDEX.get('\\') ?? 31
  }

  const drawLash = (
    baseU: number,
    baseV: number,
    a0: number,
    length: number,
    curl: number,
    rootLum: number,
    tipLum: number,
    nMax: number,
    tipGlyph: number,
    z: number,
  ) => {
    const n = Math.floor(
      Math.max(2, Math.min(nMax, (length * z * H) / (cellWidth * 0.85))),
    )
    const step = length / n
    let ue = baseU
    let ve = baseV
    for (let k = 0; k < n; k += 1) {
      const tt = k / Math.max(1, n - 1)
      const aa = a0 + curl * tt * tt
      ue += Math.cos(aa) * step
      ve += Math.sin(aa) * step
      const c = Math.floor((W / 2 + ue * z * H) / cellWidth)
      const r = Math.floor((H / 2 + ve * z * H) / cellHeight)
      if (r < 0 || r >= rows || c < 0 || c >= cols) continue
      const idx = r * cols + c
      const fade = EDGE_FADE[idx]
      if (fade <= 0.02) continue
      glyphIndices[idx] = k === n - 1 && n >= 4 ? tipGlyph : pickLashChar(aa)
      const l = (rootLum + (tipLum - rootLum) * tt) * fade
      shades[idx] = clamp(Math.floor(l * (EYE_SHADE_LEVELS - 0.01)), 0, EYE_SHADE_LEVELS - 1)
    }
  }

  const tipUpper = CHAR_INDEX.get("'") ?? 3
  const tipLower = CHAR_INDEX.get('.') ?? 1
  const charDot = CHAR_INDEX.get('.') ?? 1
  const charPlus = CHAR_INDEX.get('+') ?? 19
  const charStar = CHAR_INDEX.get('*') ?? 56

  const reset = () => {
    seedStars()
  }

  const renderFrame = (tRaw: number, dtRaw = 1 / 30): EyeShaderFrame => {
    const t = Math.max(0, tRaw)
    const dt = clamp(dtRaw, 0, 0.1)

    const zoomProg = ease(
      (t - EYE_SHADER_TIMING.zoomStart) / EYE_SHADER_TIMING.zoomDuration,
    )
    const idleBreath = ease(t / 1.8)
    const z =
      Math.exp(Math.log(EYE_SHADER_TIMING.zoomEnd) * zoomProg) *
      (1 + 0.04 * idleBreath + 0.004 * Math.sin(t * 0.9))
    const iz = 1 / z
    const px = iz / GH

    const ou = lidOpenAmount(t)
    const [gx, gy] = computeGaze(t)
    const Rp =
      RP0 *
      (0.76 + 0.24 * ease((t - 0.6) / 1.5)) *
      (1 + 0.025 * Math.sin(1.9 * t)) *
      (1 + 0.35 * zoomProg)
    const Rps = Rp * z
    const near = z < 3.4
    const hasSkin = z < 2.6
    const fadeSpec = clamp(1 - (z - 1.6) / 2.4, 0, 1)
    const fadeIn = ease(t / 0.42)

    const vf = 0.012 + 0.045 * zoomProg
    for (let i = 0; i < NS; i += 1) {
      SD[i] -= vf * dt
      if (SD[i] < 0.06) SD[i] += 0.94
    }

    for (let r = 0; r < GH; r += 1) {
      const yr = Y[r]
      const v = yr * iz
      const pmV = v - gy
      const rowOffset = r * GW

      for (let c = 0; c < GW; c += 1) {
        const xc = X[c]
        const rs = Math.hypot(xc, yr)
        const u = xc * iz
        const pmU = u - gx
        const rad = Math.hypot(pmU, pmV)

        let s = 0
        let vu = 0
        let vl = 0
        let duIn = 1
        let dlIn = 1
        let mIn = 1

        if (near) {
          s = u / WO
          const sa = clamp(s, -1.3, 1.3)
          const wu = sa < -0.12 ? 0.88 : 1.12
          const cu = Math.pow(clamp(1 - Math.pow((sa + 0.12) / wu, 2), 0, 1), 0.8)
          const cl = Math.pow(clamp(1 - Math.pow(sa - 0.08, 2), 0, 1), 0.9)
          const vt = v + 0.055 * s
          const vc = 0.03 * cl
          vl = vc + (HL * cl - vc) * (0.35 + 0.65 * ou)
          vu = vl + (-HU * cu - vl) * ou
          duIn = vt - vu
          dlIn = vl - vt
          const dIn = Math.min(duIn, dlIn)
          mIn = clamp(dIn / (1.6 * px) + 0.5, 0, 1)
        }

        const angleNorm = ((Math.atan2(pmV, pmU) / (2 * Math.PI)) % 1 + 1) % 1
        const ia = Math.floor(angleNorm * NA) % NA
        const rn = clamp((rad - Rp) / (RI - Rp), 0, 1.3)
        const rb = rn * 14
        const i0 = Math.floor(rb)
        const fr = rb - i0
        const fib =
          0.55 * A1[ia] +
          0.45 *
            (A2[(ia + i0 * 131) % NA] * (1 - fr) +
              A2[(ia + (i0 + 1) * 131) % NA] * fr)
        const zig = Math.abs(((angleNorm * 34) % 1) - 0.5) * 2 - 0.5
        const cr = 0.34 + 0.20 * (A3[ia] - 0.5) + 0.035 * zig
        const mm = smoothstep(-0.1, 0.22, rn - cr)

        // Monochrome luminance projection of amber/rust iris palette
        const amberLum = 0.64
        const rustLum = 0.3
        let irLum = mix(amberLum, rustLum, mm) * (0.45 + 1.05 * fib)
        irLum +=
          0.132 * Math.exp(-Math.pow((rn - cr) / 0.07, 2)) * (0.2 + fib)
        const cry = (A4[ia] > 0.72 ? 1 : 0) * smoothstep(0.65, 0.18, rn)
        irLum *= 1 - 0.55 * cry
        irLum *= 1 - 0.82 * smoothstep(0.62, 1.0, rn)
        irLum *= 0.55 + 0.45 * smoothstep(0, 0.07, rn)
        if (near) {
          irLum *= 0.3 + 0.7 * smoothstep(0, 0.16, duIn)
        }

        let insideLum = irLum
        if (near) {
          const cw = smoothstep(0.4, 0.95, Math.abs(s))
          const sh =
            (0.38 + 0.62 * smoothstep(0, 0.22, duIn)) *
            (0.72 + 0.28 * smoothstep(0, 0.1, dlIn)) *
            (1 - 0.3 * cw)
          let sclLum = 0.818 * sh
          sclLum = mix(sclLum, 0.604 * sh, cw * 0.35)
          const veinVal =
            clamp(
              (sampleBilinear(TV2, texSize, u * 85 + 40, v * 85 + 70) - 0.925) * 14,
              0,
              1,
            ) *
            (0.25 + 0.75 * cw) *
            smoothstep(0.12, 0.32, Math.abs(pmU))
          sclLum = mix(sclLum, 0.29, veinVal * 0.65)
          const im = clamp((RI - rad) / (1.6 * px) + 0.5, 0, 1)
          insideLum = mix(sclLum, irLum, im)
        }

        const vig = 0.25 + 0.75 * smoothstep(0, 0.3 * Rps, Rps - rs)
        const pm = clamp((Rp - rad) / (1.6 * px) + 0.5, 0, 1)
        insideLum = mix(insideLum, 0.008 * vig, pm)

        if (fadeSpec > 0) {
          const d1 = Math.hypot(pmU - 0.075, pmV + 0.04)
          const win1 = clamp(1 - (d1 - 0.03) / (1.4 * px + 0.004), 0, 1)
          const d2 = Math.hypot(pmU + 0.045, pmV - 0.05)
          const win2 = clamp(1 - (d2 - 0.009) / (1.4 * px + 0.003), 0, 1) * 0.5
          insideLum += (win1 + win2) * fadeSpec * 1.38
        }

        let finalLum = insideLum
        if (near && hasSkin) {
          const vt = v + 0.055 * s
          const mid = 0.5 * (vu + vl)
          const upper = vt < mid
          const du = Math.max(vu - vt, 0)
          const dl = Math.max(vt - vl, 0)
          const dd = upper ? du : dl
          const tx = sampleBilinear(TS, texSize, u * 120 + 100, v * 120 + 100)
          let skinLum = 0.34 * (0.9 + 0.2 * tx)
          let sh = 0.5 + 0.5 * smoothstep(0, 0.3, dd)
          sh *= 1 + 0.1 * Math.exp(-Math.pow((v + 0.2) / 0.09, 2))
          const crPos = 0.075 + 0.03 * (1 - ou)
          if (upper) {
            sh *= 1 - 0.42 * Math.exp(-Math.pow((du - crPos) / 0.02, 2))
          } else {
            sh *= 1 + 0.08 * Math.exp(-Math.pow((dl - 0.09) / 0.04, 2))
          }
          skinLum *= sh
          if (upper) {
            const lidZone = smoothstep(crPos, crPos * 0.4, du)
            skinLum = mix(skinLum, 0.475 * sh, lidZone * 0.5)
          }

          // Eyebrow hair
          const sb = clamp(1 - Math.abs(s), 0, 1)
          const eb = Math.exp(
            -Math.pow((vt + 0.42 + 0.1 * s * s) / (0.04 + 0.012 * sb), 2),
          )
          const hair = 0.55 + 0.9 * sampleBilinear(TW, twSize, u * 90, v * 30)
          skinLum = mix(skinLum, 0.07, clamp(eb * hair, 0, 0.92))

          if (upper) {
            const line = Math.exp(-Math.pow(du / 0.01, 2))
            skinLum = mix(skinLum, 0.035, clamp(line * (1 - 0.3 * ou) * 0.9, 0, 1))
          } else {
            const wl = smoothstep(0.014, 0.0, dl)
            skinLum = mix(skinLum, 0.456, wl * 0.7)
            const gl =
              Math.exp(-Math.pow((dl - 0.016) / 0.006, 2)) *
              (0.35 + 0.65 * sampleBilinear(TW, twSize, u * 60, v * 60))
            skinLum += gl * 0.49 * smoothstep(0.12, 0.5, ou)
          }

          const spMask =
            sampleBilinear(TW, twSize, u * 150 + 7, v * 150 + 3) > 0.985
              ? 0.35 * (0.4 + tx) * smoothstep(0, 0.3, dd)
              : 0
          skinLum += spMask * 0.92

          let colLum = mix(skinLum, insideLum, mIn)
          const cg =
            Math.exp(
              -(
                Math.pow((u + WO * 0.9) / 0.045, 2) +
                Math.pow((vt - 0.025) / 0.032, 2)
              ),
            ) * smoothstep(0.1, 0.5, ou)
          colLum = mix(colLum, 0.536, cg * 0.85)
          finalLum = colLum
        }

        const outIdx = rowOffset + c
        subLum[outIdx] = finalLum
        subPm[outIdx] = pm
      }
    }

    // Fast 1-pass box bloom + tone curve + edge vignette -> cell grid
    bloomBuf.set(subLum)
    for (let r = 1; r < GH - 1; r += 1) {
      const ro = r * GW
      for (let c = 1; c < GW - 1; c += 1) {
        const i = ro + c
        const center = Math.max(0, subLum[i] - 0.45)
        const n =
          (Math.max(0, subLum[i - 1] - 0.45) +
            Math.max(0, subLum[i + 1] - 0.45) +
            Math.max(0, subLum[i - GW] - 0.45) +
            Math.max(0, subLum[i + GW] - 0.45) +
            center * 2) /
          6
        bloomBuf[i] = subLum[i] + n * 0.55
      }
    }

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const sr = r * SS
        const sc = c * SS
        let lSum = 0
        let pmSum = 0
        for (let dr = 0; dr < SS; dr += 1) {
          const base = (sr + dr) * GW + sc
          for (let dc = 0; dc < SS; dc += 1) {
            const si = base + dc
            const mapped =
              (1 - Math.exp(-2.0 * Math.max(0, bloomBuf[si]))) * fadeIn
            lSum += mapped
            pmSum += subPm[si]
          }
        }
        const cellIdx = r * cols + c
        const avgLum =
          lSum * 0.25 * (1 - 0.25 * smoothstep(0.4, 1.0, RSC[cellIdx])) * EDGE_FADE[cellIdx]
        const avgPm = pmSum * 0.25
        cellLum[cellIdx] = avgLum
        pmCell[cellIdx] = avgPm
        vigCell[cellIdx] =
          (0.25 + 0.75 * smoothstep(0, 0.3 * Rps, Rps - RSC[cellIdx])) * EDGE_FADE[cellIdx]

        const li = Math.pow(clamp(avgLum, 0, 1), 0.72)
        let ri = Math.floor(clamp((li + (HSC[cellIdx] - 0.5) * 0.07) * NR, 0, NR))
        if (avgPm < 0.5 && ri < 3) ri = 3
        glyphIndices[cellIdx] = ri
        shades[cellIdx] = clamp(
          Math.floor(clamp(avgLum * 1.15, 0, 1) * (EYE_SHADE_LEVELS - 0.01)),
          0,
          EYE_SHADE_LEVELS - 1,
        )
      }
    }

    // Subtle monochrome stars deep inside the pupil as zoom opens
    const starAmt = ease((t - (EYE_SHADER_TIMING.zoomStart - 0.2)) / 1.1)
    if (starAmt > 0.01) {
      const gs = Math.min(4.5, 0.085 * Math.pow(z, 1.25))
      const offx = gx * z
      const offy = gy * z
      for (let i = 0; i < NS; i += 1) {
        const d = SD[i]
        const c = Math.floor((W * 0.5 + (SX[i] * gs / d + offx) * H) / cellWidth)
        const r = Math.floor((H * 0.5 + (SY[i] * gs / d + offy) * H) / cellHeight)
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue
        const idx = r * cols + c
        if (pmCell[idx] <= 0.5) continue
        const alpha =
          smoothstep(1.0, 0.82, d) *
          (0.8 + 0.2 * Math.sin(t * SF[i] + SPH[i])) *
          starAmt
        if (alpha <= 0.05) continue
        const b = SB[i] * alpha * (1 + 0.05 / d)
        if (b <= cellLum[idx] * 0.7) continue
        glyphIndices[idx] = b < 0.22 ? charDot : b < 0.45 ? charPlus : charStar
        const level = clamp(0.35 + 0.9 * b, 0, 1) * vigCell[idx]
        shades[idx] = clamp(
          Math.floor(level * (EYE_SHADE_LEVELS - 0.01)),
          0,
          EYE_SHADE_LEVELS - 1,
        )
      }
    }

    // Stamp upper & lower monochrome eyelashes
    if (hasSkin && ou >= 0) {
      const cl = 1 - Math.pow(ou, 0.8)
      for (const lash of upperLashes) {
        const u0 = lash.s0 * WO
        const { vu } = lidEdgesScalar(u0, ou)
        const bv = vu - 0.055 * lash.s0
        const aOpen = ((-90 + 26 * lash.s0) * Math.PI) / 180
        const aClosed =
          lash.s0 >= 0
            ? ((90 - 20 * lash.s0) * Math.PI) / 180
            : ((-270 - 20 * lash.s0) * Math.PI) / 180
        const a0 = aOpen + (aClosed - aOpen) * cl
        const edge = Math.sqrt(Math.max(0, 1 - lash.s0 * lash.s0))
        const length = (0.07 + 0.05 * edge) * lash.lengthFactor
        const curl = ((-22 * lash.s0 * Math.PI) / 180) * (1 - cl)
        drawLash(u0, bv, a0, length, curl, 0.26, 0.44, 14, tipUpper, z)
      }

      for (const lash of lowerLashes) {
        const u0 = lash.s0 * WO
        const { vl, cl: clEdge } = lidEdgesScalar(u0, ou)
        const bv = vl - 0.055 * lash.s0
        const a0 = ((90 - 20 * lash.s0) * Math.PI) / 180
        const length = 0.034 * (0.5 + 0.8 * clEdge) * lash.lengthFactor
        const curl = ((12 * (lash.s0 > 0 ? 1 : -1)) * Math.PI) / 180
        drawLash(u0, bv, a0, length, curl, 0.24, 0.42, 6, tipLower, z)
      }
    }

    return { cols, rows, glyphIndices, shades }
  }

  return { renderFrame, reset }
}
