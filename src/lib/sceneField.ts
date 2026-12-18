import { HERO_CANVAS_CONFIG } from '../utils/canvasMath'

export interface SceneFieldPalette {
  id: 'tech' | 'gaming' | 'music' | 'photography'
  indexLabel: string
  hint: string
  edge: string
  warm: string
  cool: string
  focusX: number
  focusY: number
  angleDeg: number
}

// Editorial palettes grounded in obsidian (#09090b), bone (#f4f4f0), and restrained crimson (#d71921).
// Each chapter shifts radial focus & atmospheric tint gently to mirror its stage layout while preserving contrast.
export const SCENE_PALETTES: readonly SceneFieldPalette[] = [
  {
    id: 'tech',
    indexLabel: '01',
    hint: 'move across bus or click to dispatch signal',
    edge: '#F4D4D6',
    warm: '#D71921',
    cool: '#1E060A',
    focusX: 0.72,
    focusY: 0.44,
    angleDeg: 132,
  },
  {
    id: 'gaming',
    indexLabel: '02',
    hint: 'track moving targets or click to snap',
    edge: '#F4DCD8',
    warm: '#C21D2E',
    cool: '#120813',
    focusX: 0.28,
    focusY: 0.5,
    angleDeg: 218,
  },
  {
    id: 'music',
    indexLabel: '03',
    hint: 'scrub harmonic bands or tap to send pulse',
    edge: '#EAE6F4',
    warm: '#9E1F3B',
    cool: '#0C0B17',
    focusX: 0.5,
    focusY: 0.66,
    angleDeg: 176,
  },
  {
    id: 'photography',
    indexLabel: '04',
    hint: 'open the photo archive',
    edge: '#F4F4F0',
    warm: '#8D6952',
    cool: '#14100D',
    focusX: 0.7,
    focusY: 0.46,
    angleDeg: 146,
  },
] as const

const hexToRgbVec3 = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
]

const hexToRgb255 = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
]

const PALETTE_VECS = SCENE_PALETTES.map((p) => ({
  edge: hexToRgbVec3(p.edge),
  warm: hexToRgbVec3(p.warm),
  cool: hexToRgbVec3(p.cool),
  rgb255: {
    edge: hexToRgb255(p.edge),
    warm: hexToRgb255(p.warm),
    cool: hexToRgb255(p.cool),
  },
}))

const sineInOut = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t)

export interface SceneFieldMorphState {
  i0: number
  i1: number
  mx: number
}

export interface SceneGradientState {
  warmRgb: [number, number, number]
  coolRgb: [number, number, number]
  edgeRgb: [number, number, number]
  focusX: number
  focusY: number
  angleDeg: number
  cssBackground: string
}

/**
 * Exponentially damps scroll progress in real time so fast wheel flicks or scrollbar drags
 * produce velvety, continuous WebGL and gradient transitions rather than choppy jumps.
 */
export function dampSceneProgress(
  current: number,
  target: number,
  dtSeconds: number,
  rate: number = 7.5,
): number {
  const clampedTarget = Math.min(1, Math.max(0, target))
  const clampedCurrent = Math.min(1, Math.max(0, current))
  const delta = clampedTarget - clampedCurrent
  if (Math.abs(delta) < 0.0004) return clampedTarget
  if (dtSeconds <= 0) return clampedCurrent
  const alpha = 1 - Math.exp(-rate * Math.min(0.1, dtSeconds))
  return clampedCurrent + delta * alpha
}

/**
 * Maps ScrollScenes scrubbed timeline progress (0..1) into WebGL silhouette morph state.
 * Uses a gentle sine ease across 0.06..0.94 so velocity stays liquid during continuous scroll.
 */
export function computeSceneFieldMorph(
  scrollProgress: number,
  sceneCount: number,
  holdDuration: number,
): SceneFieldMorphState {
  const count = Math.max(1, Math.floor(sceneCount))
  if (count === 1) return { i0: 0, i1: 0, mx: 0 }

  const slices = count - 1
  const total = slices + holdDuration
  const timelinePos = Math.min(total, Math.max(0, scrollProgress * total))

  if (timelinePos >= slices) {
    return { i0: slices, i1: slices, mx: 0 }
  }

  const segment = Math.min(slices - 1, Math.floor(timelinePos))
  const local = timelinePos - segment

  let mx = 0
  if (local >= 0.94) {
    mx = 1
  } else if (local > 0.06) {
    mx = sineInOut((local - 0.06) / 0.88)
  }

  return {
    i0: segment,
    i1: segment + 1,
    mx,
  }
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  return [
    Math.round(lerpNum(a[0], b[0], t)),
    Math.round(lerpNum(a[1], b[1], t)),
    Math.round(lerpNum(a[2], b[2], t)),
  ]
}

/**
 * Computes continuous multi-layer atmospheric CSS gradient parameters synced to scroll progress.
 * Works both as a subtle top atmospheric wash and as the full WebGL fallback without blur filters.
 */
export function interpolateSceneGradient(
  scrollProgress: number,
  sceneCount: number = SCENE_PALETTES.length,
  holdDuration: number = 0.65,
): SceneGradientState {
  const { i0, i1, mx } = computeSceneFieldMorph(
    scrollProgress,
    sceneCount,
    holdDuration,
  )
  const p0 = SCENE_PALETTES[i0] ?? SCENE_PALETTES[0]
  const p1 = SCENE_PALETTES[i1] ?? SCENE_PALETTES[0]
  const v0 = PALETTE_VECS[i0] ?? PALETTE_VECS[0]
  const v1 = PALETTE_VECS[i1] ?? PALETTE_VECS[0]

  const warmRgb = lerpRgb(v0.rgb255.warm, v1.rgb255.warm, mx)
  const coolRgb = lerpRgb(v0.rgb255.cool, v1.rgb255.cool, mx)
  const edgeRgb = lerpRgb(v0.rgb255.edge, v1.rgb255.edge, mx)
  const focusX = lerpNum(p0.focusX, p1.focusX, mx)
  const focusY = lerpNum(p0.focusY, p1.focusY, mx)
  const angleDeg = Math.round(lerpNum(p0.angleDeg, p1.angleDeg, mx) * 10) / 10

  const fxPct = `${Math.round(focusX * 1000) / 10}%`
  const fyPct = `${Math.round(focusY * 1000) / 10}%`
  const secondaryX = `${Math.round((1 - focusX * 0.72) * 1000) / 10}%`
  const secondaryY = `${Math.round((1 - focusY * 0.65) * 1000) / 10}%`

  const cssBackground = [
    `radial-gradient(62% 58% at ${fxPct} ${fyPct}, rgba(${warmRgb[0]}, ${warmRgb[1]}, ${warmRgb[2]}, 0.16) 0%, rgba(${coolRgb[0]}, ${coolRgb[1]}, ${coolRgb[2]}, 0.22) 48%, rgba(9, 9, 11, 0) 84%)`,
    `radial-gradient(46% 42% at ${secondaryX} ${secondaryY}, rgba(${edgeRgb[0]}, ${edgeRgb[1]}, ${edgeRgb[2]}, 0.04) 0%, rgba(9, 9, 11, 0) 74%)`,
    `linear-gradient(${angleDeg}deg, rgba(${coolRgb[0]}, ${coolRgb[1]}, ${coolRgb[2]}, 0.24) 0%, rgba(9, 9, 11, 0) 48%, rgba(${warmRgb[0]}, ${warmRgb[1]}, ${warmRgb[2]}, 0.075) 100%)`,
  ].join(', ')

  return {
    warmRgb,
    coolRgb,
    edgeRgb,
    focusX,
    focusY,
    angleDeg,
    cssBackground,
  }
}

const VERTEX_SHADER = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`

// Sculpted scroll-reactive atmospheric gradients + subtle dot-matrix grid + film grain on #09090b
const FRAGMENT_SHADER = `precision highp float;
uniform vec2 res;
uniform float t;
uniform float f0;
uniform float f1;
uniform float mx;
uniform vec3 e0;
uniform vec3 a0;
uniform vec3 b0;
uniform vec3 e1;
uniform vec3 a1;
uniform vec3 b1;
uniform vec2 focus;

float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);
}
float F(float i,vec2 q){
  if(i<.5) return q.x-(.12+.30*sin(q.y*1.75+.45));
  if(i<1.5) return (-.52+1.04*exp(-(q.x+.08)*(q.x+.08)*2.1))-q.y*.85;
  if(i<2.5) return q.y-(.06+.26*sin(q.x*2.2+1.0));
  return -q.x+.06+.48*exp(-(q.y-.04)*(q.y-.04)*2.4);
}

void main(){
  vec2 uv=gl_FragCoord.xy/max(res,vec2(1.));
  float aspect=res.x/max(res.y,1.);
  vec2 p=vec2((uv.x*2.-1.)*min(aspect,1.35), uv.y*2.-1.);
  vec2 w=vec2(vn(p*.85+vec2(0.,t*.10)),vn(p*.85+vec2(5.2,1.3)-t*.08))-.5;
  vec2 q=p+w*.24;

  float f=mix(F(f0,q),F(f1,q),mx);
  vec3 e=mix(e0,e1,mx), a=mix(a0,a1,mx), b=mix(b0,b1,mx);

  // Dual directional gradient field tied to the active scene focus
  vec2 fDelta=vec2((uv.x-focus.x)*min(aspect,1.45), (1.-uv.y)-focus.y);
  float fGlow=exp(-dot(fDelta,fDelta)*3.2);
  vec2 cDelta=vec2((uv.x-(1.-focus.x*0.7))*min(aspect,1.45), uv.y-(1.-focus.y*0.65));
  float cGlow=exp(-dot(cDelta,cDelta)*2.4);

  float g=clamp(.5+.78*(q.y*.72-q.x*.35)+(vn(q*1.05+t*.04)-.5)*.38,0.,1.);
  vec3 body=mix(b,a,smoothstep(0.,1.,g));
  vec3 inside=mix(mix(body,e,.68),body,smoothstep(-.05,.72,f));
  float al=smoothstep(-.36,.24,f);

  vec3 baseDark=vec3(.0353,.0353,.0431);
  vec3 tintDark=baseDark+b*.042+a*(fGlow*.13)+e*(cGlow*.022);
  vec3 col=mix(tintDark, mix(tintDark, inside, .25), al);

  // Subtle dot-matrix grid anchored to atmospheric intensity so identity carries cleanly through scroll scenes
  vec2 dotCell=fract(gl_FragCoord.xy/22.)-.5;
  float dotMask=1.-smoothstep(.045,.105,length(dotCell));
  float gridEnergy=clamp(fGlow*.65+al*.35,0.,1.);
  col+=mix(vec3(.024,.024,.028), mix(e,a,.38)*.095, gridEnergy)*dotMask;

  // Soft vertical edge vignette so top/bottom transition seamlessly into Hero and Photos sections
  float vFade=smoothstep(0.,.14,uv.y)*smoothstep(1.,.86,uv.y);
  col=mix(baseDark,col,vFade);

  float gn=h(gl_FragCoord.xy+fract(t*6.4)*vec2(91.,37.))-.5;
  float lum=dot(col,vec3(.3,.59,.11));
  col+=gn*(.028+.088*lum*(1.-lum))*vFade;

  gl_FragColor=vec4(col,1.);
}`

const UNIFORM_NAMES = [
  'res',
  't',
  'f0',
  'f1',
  'mx',
  'e0',
  'a0',
  'b0',
  'e1',
  'a1',
  'b1',
  'focus',
] as const

type UniformName = (typeof UNIFORM_NAMES)[number]

export function detectSoftwareWebGLRendererString(rendererString: string): boolean {
  return /SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(rendererString)
}

export function isSoftwareWebGLRenderer(gl: WebGLRenderingContext): boolean {
  try {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    const unmasked = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
      : ''
    const renderer = String(gl.getParameter(gl.RENDERER) ?? '')
    return detectSoftwareWebGLRendererString(`${unmasked} ${renderer}`)
  } catch {
    return false
  }
}

export interface SceneFieldRenderer {
  isSoftware: boolean
  draw(timeSec: number, state: SceneFieldMorphState): void
  dispose(): void
}

const compileShader = (
  gl: WebGLRenderingContext,
  type: number,
  source: string,
) => {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('createShader failed')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'shader compile failed')
  }
  return shader
}

export function createSceneField(
  canvas: HTMLCanvasElement,
): SceneFieldRenderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  })
  if (!gl) return null

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? 'shader link failed'
    gl.deleteProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    throw new Error(log)
  }
  gl.useProgram(program)

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  )
  const loc = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  const uniforms = Object.fromEntries(
    UNIFORM_NAMES.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Record<UniformName, WebGLUniformLocation | null>

  const isSoftware = isSoftwareWebGLRenderer(gl)

  return {
    isSoftware,
    draw(timeSec, { i0, i1, mx }) {
      const from = PALETTE_VECS[i0] ?? PALETTE_VECS[0]
      const to = PALETTE_VECS[i1] ?? PALETTE_VECS[0]
      const p0 = SCENE_PALETTES[i0] ?? SCENE_PALETTES[0]
      const p1 = SCENE_PALETTES[i1] ?? SCENE_PALETTES[0]
      const focusX = lerpNum(p0.focusX, p1.focusX, mx)
      const focusY = lerpNum(p0.focusY, p1.focusY, mx)

      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uniforms.res, canvas.width, canvas.height)
      gl.uniform1f(uniforms.t, timeSec)
      gl.uniform1f(uniforms.f0, i0)
      gl.uniform1f(uniforms.f1, i1)
      gl.uniform1f(uniforms.mx, mx)
      gl.uniform3fv(uniforms.e0, from.edge)
      gl.uniform3fv(uniforms.a0, from.warm)
      gl.uniform3fv(uniforms.b0, from.cool)
      gl.uniform3fv(uniforms.e1, to.edge)
      gl.uniform3fv(uniforms.a1, to.warm)
      gl.uniform3fv(uniforms.b1, to.cool)
      gl.uniform2f(uniforms.focus, focusX, focusY)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    },
  }
}

export const SCENE_ACCENT_HEX = `rgb(${HERO_CANVAS_CONFIG.ACCENT_RGB.join(', ')})`
