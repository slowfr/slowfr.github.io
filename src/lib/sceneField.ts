import { HERO_CANVAS_CONFIG } from '../utils/canvasMath'

export interface SceneFieldPalette {
  id: 'tech' | 'gaming' | 'music' | 'photography'
  indexLabel: string
  hint: string
  edge: string
  warm: string
  cool: string
}

// Editorial palettes tuned to obsidian (#09090b), bone (#f4f4f0), and crimson (#d71921).
// Soft luminance keeps full contrast behind typography across every morph transition.
export const SCENE_PALETTES: readonly SceneFieldPalette[] = [
  {
    id: 'tech',
    indexLabel: '01',
    hint: 'move cursor to trace nodes',
    edge: '#F4D4D6',
    warm: '#D71921',
    cool: '#1E060A',
  },
  {
    id: 'gaming',
    indexLabel: '02',
    hint: 'drag the reticle',
    edge: '#F4E8E6',
    warm: '#B81D2C',
    cool: '#140910',
  },
  {
    id: 'music',
    indexLabel: '03',
    hint: 'scrub or tap to pulse',
    edge: '#E6E2EE',
    warm: '#8E2438',
    cool: '#0E0D16',
  },
  {
    id: 'photography',
    indexLabel: '04',
    hint: 'open the photo archive',
    edge: '#F4F4F0',
    warm: '#7D6A56',
    cool: '#12100E',
  },
] as const

const hexToRgbVec3 = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
]

const PALETTE_VECS = SCENE_PALETTES.map((p) => ({
  edge: hexToRgbVec3(p.edge),
  warm: hexToRgbVec3(p.warm),
  cool: hexToRgbVec3(p.cool),
}))

const sineInOut = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t)

export interface SceneFieldMorphState {
  i0: number
  i1: number
  mx: number
}

/**
 * Exponentially damps scroll progress in real time so fast wheel flicks or scrollbar drags
 * produce velvety, continuous WebGL morph transitions rather than choppy frame jumps.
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

const VERTEX_SHADER = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`

// Sculpted breathable gradient silhouettes + animated film grain tuned for subtle depth over #09090b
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

float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);
}
float F(float i,vec2 q){
  if(i<.5) return q.x-(.14+.30*sin(q.y*1.75+.45));
  if(i<1.5) return (-.58+1.06*exp(-(q.x+.08)*(q.x+.08)*2.1))-q.y*.88;
  if(i<2.5) return q.y-(.08+.26*sin(q.x*2.2+1.0));
  return -q.x+.04+.48*exp(-(q.y-.04)*(q.y-.04)*2.4);
}

void main(){
  vec2 uv=gl_FragCoord.xy/max(res,vec2(1.));
  float aspect=res.x/max(res.y,1.);
  vec2 p=vec2((uv.x*2.-1.)*min(aspect,1.35), uv.y*2.-1.);
  vec2 w=vec2(vn(p*.85+vec2(0.,t*.11)),vn(p*.85+vec2(5.2,1.3)-t*.09))-.5;
  vec2 q=p+w*.24;

  float f=mix(F(f0,q),F(f1,q),mx);
  vec3 e=mix(e0,e1,mx), a=mix(a0,a1,mx), b=mix(b0,b1,mx);

  float g=clamp(.5+.78*(q.y*.72-q.x*.35)+(vn(q*1.05+t*.045)-.5)*.38,0.,1.);
  vec3 body=mix(b,a,smoothstep(0.,1.,g));
  vec3 inside=mix(mix(body,e,.74),body,smoothstep(-.05,.72,f));
  float al=smoothstep(-.34,.22,f);

  vec3 baseDark=vec3(.0353,.0353,.0431);
  vec3 tintDark=baseDark+b*.03;
  vec3 col=mix(tintDark, mix(baseDark, inside, .24), al);

  // Soft vertical edge vignette so top/bottom transition cleanly into #09090b sections
  float vFade=smoothstep(0.,.14,uv.y)*smoothstep(1.,.86,uv.y);
  col=mix(baseDark,col,vFade);

  float gn=h(gl_FragCoord.xy+fract(t*7.13)*vec2(91.,37.))-.5;
  float lum=dot(col,vec3(.3,.59,.11));
  col+=gn*(.032+.095*lum*(1.-lum))*vFade;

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
] as const

type UniformName = (typeof UNIFORM_NAMES)[number]

export interface SceneFieldRenderer {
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

  return {
    draw(timeSec, { i0, i1, mx }) {
      const from = PALETTE_VECS[i0] ?? PALETTE_VECS[0]
      const to = PALETTE_VECS[i1] ?? PALETTE_VECS[0]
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
