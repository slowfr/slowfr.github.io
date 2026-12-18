import { lazy, Suspense, useEffect, useState } from 'react'
import { useReducedMotion } from '../lib/motion'
import { useCursorInteractionsEnabled } from '../utils/useCursorInteractions'
import { SCENES, type SceneSpec } from './scenes/shared'

const AnimatedScrollScenes = lazy(() =>
  import('./AnimatedScrollScenes').then((m) => ({
    default: m.AnimatedScrollScenes,
  })),
)

function StaticSceneCard({ scene }: { scene: SceneSpec }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const timer = window.setTimeout(() => setVisible(true), 50)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <section
      data-reduced-scene={scene.id}
      className={`relative mx-auto w-full max-w-6xl overflow-hidden border-t border-line px-6 py-16 md:px-12 md:py-24 transition-all duration-700 ease-out ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
      }`}
    >
      <div className="relative w-full">
        <div className="pointer-events-none absolute inset-0 flex select-none overflow-hidden items-center justify-center opacity-15">
          <span className="font-display text-[clamp(4rem,18vw,20rem)] leading-[0.82] tracking-[0.02em] text-ink">
            {scene.displayWord}
          </span>
        </div>

        <div className="relative z-10 grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10">
          <div className="min-w-0 md:col-span-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-display text-xs font-bold tabular-nums tracking-[0.16em] text-accent">
                  {scene.palette.indexLabel}
                </span>
                <span className="h-px w-8 bg-ink/25" />
              </div>
              </div>

            <h2 className="font-display text-[clamp(2.5rem,5.4vw,4.85rem)] leading-[0.88] tracking-[0.015em] text-ink pb-[0.18em]">
              {scene.heading}
            </h2>

            <div className="mt-4 max-w-[38ch] space-y-4 text-pretty sm:mt-5">
              <p className="font-sans text-sm leading-[1.7] text-muted sm:text-[1.03125rem]">
                {scene.copy}
              </p>
              <p className="font-display text-xs font-bold leading-relaxed tracking-[0.03em] text-ink/90 sm:text-[0.875rem]">
                {scene.items.map((item, idx) => (
                  <span key={item}>
                    {idx > 0 && <span className="mx-1.5 text-accent">·</span>}
                    <span>{item}</span>
                  </span>
                ))}
              </p>
            </div>

            <p className="mt-4 font-sans text-xs tracking-wide text-muted sm:mt-6">
              {scene.palette.hint}
            </p>
          </div>

          <div className="min-w-0 md:col-span-7">
            <div className="relative flex h-[220px] w-full items-center justify-center overflow-hidden rounded-[3px] border border-ink/12 bg-obsidian/55 sm:h-[280px]">
              <svg className="h-28 w-28 text-accent/80" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
                {scene.id === 'tech' && (
                  <>
                    <rect x="20" y="20" width="60" height="60" rx="4" />
                    <circle cx="50" cy="50" r="16" />
                    <line x1="50" y1="20" x2="50" y2="34" />
                    <line x1="50" y1="66" x2="50" y2="80" />
                    <line x1="20" y1="50" x2="34" y2="50" />
                    <line x1="66" y1="50" x2="80" y2="50" />
                  </>
                )}
                {scene.id === 'gaming' && (
                  <>
                    <rect x="15" y="30" width="70" height="40" rx="8" />
                    <circle cx="35" cy="50" r="8" />
                    <circle cx="65" cy="44" r="4" />
                    <circle cx="75" cy="56" r="4" />
                  </>
                )}
                {scene.id === 'music' && (
                  <>
                    <circle cx="50" cy="50" r="35" strokeDasharray="4 4" />
                    <circle cx="50" cy="50" r="12" />
                    <circle cx="50" cy="50" r="3" fill="currentColor" />
                  </>
                )}
                {scene.id === 'photography' && (
                  <>
                    <rect x="20" y="25" width="60" height="50" rx="6" />
                    <circle cx="50" cy="50" r="15" />
                    <circle cx="70" cy="38" r="3" fill="currentColor" />
                  </>
                )}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function StaticStackedScenes() {
  return (
    <div id="scenes" data-testid="scroll-scenes" className="bg-base">
      {SCENES.map((scene) => (
        <StaticSceneCard key={scene.id} scene={scene} />
      ))}
    </div>
  )
}

export function ScrollScenes() {
  const reducedMotion = useReducedMotion()
  const cursorEnabled = useCursorInteractionsEnabled()
  const [isCoarseDevice, setIsCoarseDevice] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(hover: none)').matches
      : false,
  )

  useEffect(() => {
    const mql = window.matchMedia('(pointer: coarse)')
    const hoverMql = window.matchMedia('(hover: none)')
    const update = () => setIsCoarseDevice(mql.matches || hoverMql.matches)
    update()
    mql.addEventListener('change', update)
    hoverMql.addEventListener('change', update)
    return () => {
      mql.removeEventListener('change', update)
      hoverMql.removeEventListener('change', update)
    }
  }, [])

  if (reducedMotion || isCoarseDevice) {
    return <StaticStackedScenes />
  }

  return (
    <Suspense fallback={<StaticStackedScenes />}>
      <AnimatedScrollScenes cursorEnabled={cursorEnabled} />
    </Suspense>
  )
}
