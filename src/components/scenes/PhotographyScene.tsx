import { useGSAP } from '@gsap/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { pixelPhotos } from 'virtual:pixel-gallery'
import { gsap } from '../../lib/gsap'
import {
  DottedItemsLine,
  type SceneComponentProps,
  SceneGiantTitle,
  SceneHeading,
  SceneIndexLabel,
} from './shared'

type GuideMode = 'thirds' | 'cross'
type ToneMode = 'natural' | 'mono' | 'warm'

function PhotographySurface({
  reducedMotion,
  cursorEnabled,
}: {
  reducedMotion: boolean
  cursorEnabled: boolean
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const reticleRef = useRef<HTMLDivElement>(null)
  const [imgBroken, setImgBroken] = useState(false)
  const [guideMode, setGuideMode] = useState<GuideMode>('thirds')
  const [toneMode, setToneMode] = useState<ToneMode>('mono')
  const [afFlash, setAfFlash] = useState(false)
  const afTimerRef = useRef<number>(0)
  const previewPhoto = pixelPhotos[0] ?? null

  const triggerAfLock = useCallback(() => {
    if (afTimerRef.current !== 0) window.clearTimeout(afTimerRef.current)
    setAfFlash(true)
    afTimerRef.current = window.setTimeout(() => {
      afTimerRef.current = 0
      setAfFlash(false)
    }, 320)
  }, [])

  useEffect(() => {
    return () => {
      if (afTimerRef.current !== 0) window.clearTimeout(afTimerRef.current)
    }
  }, [])

  useGSAP(
    () => {
      const stage = stageRef.current
      const outer = outerRef.current
      const inner = innerRef.current
      const reticle = reticleRef.current
      if (!stage || !outer || !inner || !reticle || reducedMotion || !cursorEnabled) {
        return
      }

      const outerX = gsap.quickTo(outer, 'x', { duration: 0.55, ease: 'power3.out' })
      const outerY = gsap.quickTo(outer, 'y', { duration: 0.55, ease: 'power3.out' })
      const innerX = gsap.quickTo(inner, 'x', { duration: 0.55, ease: 'power3.out' })
      const innerY = gsap.quickTo(inner, 'y', { duration: 0.55, ease: 'power3.out' })
      const reticleX = gsap.quickTo(reticle, 'x', { duration: 0.45, ease: 'power3.out' })
      const reticleY = gsap.quickTo(reticle, 'y', { duration: 0.45, ease: 'power3.out' })

      const onPointerMove = (e: PointerEvent) => {
        const rect = stage.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
        outerX(nx * -8)
        outerY(ny * -8)
        innerX(nx * -15)
        innerY(ny * -15)
        reticleX(nx * 24)
        reticleY(ny * 24)
      }

      const onPointerLeave = () => {
        outerX(0)
        outerY(0)
        innerX(0)
        innerY(0)
        reticleX(0)
        reticleY(0)
      }

      stage.addEventListener('pointermove', onPointerMove)
      stage.addEventListener('pointerleave', onPointerLeave)

      return () => {
        stage.removeEventListener('pointermove', onPointerMove)
        stage.removeEventListener('pointerleave', onPointerLeave)
        gsap.set([outer, inner, reticle], { clearProps: 'x,y' })
      }
    },
    { scope: stageRef, dependencies: [reducedMotion, cursorEnabled] },
  )

  const lensReadout = previewPhoto?.specs
    ? previewPhoto.specs.split(' · ').slice(0, 2).join(' · ')
    : '24mm · f/1.9'

  const imgToneClass =
    toneMode === 'mono'
      ? 'opacity-35 grayscale group-hover:opacity-50'
      : toneMode === 'warm'
        ? 'opacity-45 sepia-[0.38] contrast-110 group-hover:opacity-60'
        : 'opacity-42 grayscale-0 group-hover:opacity-58'

  return (
    <div data-testid="scene-surface-photography" className="flex w-full flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 rounded-[3px] border border-ink/14 bg-obsidian/70 p-1">
          {(
            [
              { id: 'thirds', label: 'Thirds' },
              { id: 'cross', label: 'Cross' },
            ] as const
          ).map((g) => {
            const selected = guideMode === g.id
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setGuideMode(g.id)
                  triggerAfLock()
                }}
                className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] px-2.5 font-sans text-[11px] font-medium transition-colors duration-150 sm:px-3 sm:text-xs ${
                  selected ? 'bg-ink text-base' : 'text-muted hover:text-ink'
                }`}
              >
                {g.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1 rounded-[3px] border border-ink/14 bg-obsidian/70 p-1">
          {(
            [
              { id: 'natural', label: 'Natural' },
              { id: 'mono', label: 'Mono' },
              { id: 'warm', label: 'Warm' },
            ] as const
          ).map((t) => {
            const selected = toneMode === t.id
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setToneMode(t.id)
                  triggerAfLock()
                }}
                className={`min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap rounded-[2px] px-2.5 font-sans text-[11px] font-medium transition-colors duration-150 sm:px-3 sm:text-xs ${
                  selected ? 'bg-ink text-base' : 'text-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      <div
        ref={stageRef}
        className="group relative h-[195px] w-full overflow-hidden rounded-[3px] border border-ink/16 bg-obsidian/85 transition-colors duration-200 hover:border-ink/30 sm:h-[250px] md:h-[345px]"
      >
        <a
          href="#photos"
          aria-label="Open the photo gallery"
          onClick={() => triggerAfLock()}
          className={`absolute inset-0 z-10 block focus-visible:outline-none ${
            cursorEnabled ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
        >
          {previewPhoto && !imgBroken ? (
            <picture className="contents">
              <source type="image/avif" srcSet={previewPhoto.grid.avif} />
              <source type="image/webp" srcSet={previewPhoto.grid.webp} />
              <img
                src={previewPhoto.grid.jpeg}
                width={previewPhoto.grid.width}
                height={previewPhoto.grid.height}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgBroken(true)}
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-all duration-500 ${imgToneClass} ${
                  reducedMotion ? '' : 'group-hover:scale-[1.02]'
                }`}
              />
            </picture>
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-surface via-obsidian to-base"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-obsidian/95 via-base/35 to-base/65"
          />
        </a>

        {guideMode === 'thirds' ? (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-5 left-1/3 z-10 w-px bg-ink/15"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-5 left-2/3 z-10 w-px bg-ink/15"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-1/3 z-10 h-px bg-ink/15"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-2/3 z-10 h-px bg-ink/15"
            />
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-5 left-1/2 z-10 w-px bg-ink/18"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 top-1/2 z-10 h-px bg-ink/18"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/14 sm:h-36 sm:w-36"
            />
          </>
        )}

        <div
          ref={outerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 z-10 rounded-[2px] border border-ink/18 sm:inset-5"
        />
        <div
          ref={innerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-9 z-10 rounded-[2px] border border-ink/12 sm:inset-11"
        />

        <div
          ref={reticleRef}
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-1/2 z-10 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border transition-transform duration-200 sm:h-24 sm:w-24 ${
            afFlash ? 'scale-90 border-accent' : 'scale-100 border-accent/85'
          }`}
        >
          <span className="absolute left-1/2 top-3 bottom-3 w-px -translate-x-1/2 bg-ink/60" />
          <span className="absolute top-1/2 left-3 right-3 h-px -translate-y-1/2 bg-ink/60" />
        </div>

        <div className="pointer-events-none absolute inset-x-5 bottom-3 z-20 flex items-center justify-between">
          <span className="font-display text-xs tabular-nums tracking-wider text-ink/90">
            {lensReadout}
          </span>
          <a
            href="#photos"
            className="pointer-events-auto inline-flex min-h-[40px] items-center font-sans text-xs font-medium text-ink transition-transform duration-200 hover:translate-x-0.5 hover:text-accent"
          >
            Photos →
          </a>
        </div>
      </div>
    </div>
  )
}

export function PhotographyScene({ scene, reducedMotion, cursorEnabled }: SceneComponentProps) {
  const { palette } = scene
  return (
    <div className="relative w-full">
      <SceneGiantTitle scene={scene} />

      <div
        data-scene-layer="mid"
        className="relative z-10 grid w-full grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10 lg:gap-12"
      >
        <div className="min-w-0 md:col-span-6">
          <SceneIndexLabel label={palette.indexLabel} />

          <SceneHeading heading={scene.heading} size="compact" />

          <div
            data-scene-copy
            className="mt-4 max-w-[42ch] space-y-4 will-change-transform sm:mt-5"
          >
            <p className="text-pretty font-sans text-sm leading-[1.7] text-muted sm:text-[1.03125rem]">
              {scene.copy}
            </p>
            <DottedItemsLine items={scene.items} />
          </div>

          <div data-scene-hint className="mt-5 will-change-transform sm:mt-6">
            <a
              href="#photos"
              className="inline-flex min-h-10 items-center justify-center rounded-[3px] border border-ink/22 bg-obsidian/60 px-5 font-sans text-xs font-medium tracking-wide text-ink transition-colors duration-150 hover:border-accent/70 hover:text-accent"
            >
              {palette.hint} →
            </a>
          </div>
        </div>

        <div data-scene-surface className="min-w-0 will-change-transform md:col-span-6">
          <PhotographySurface reducedMotion={reducedMotion} cursorEnabled={cursorEnabled} />
        </div>
      </div>
    </div>
  )
}
