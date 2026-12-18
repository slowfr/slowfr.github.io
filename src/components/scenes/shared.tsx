import { SCENE_PALETTES, type SceneFieldPalette } from '../../lib/sceneField'

export interface SceneSpec {
  id: 'tech' | 'gaming' | 'music' | 'photography'
  displayWord: string
  heading: string
  copy: string
  items: readonly string[]
  palette: SceneFieldPalette
  giantAlignClass: string
}

export const SCENES: readonly SceneSpec[] = [
  {
    id: 'tech',
    displayWord: 'coding',
    heading: 'tech',
    copy: "I don't really code. I build PCs, tweak hardware, and use AI to put cool things together. (this whole website is fully vibe coded ;))",
    items: ['custom PCs', 'hardware', 'AI builds'],
    palette: SCENE_PALETTES[0],
    giantAlignClass: 'items-start justify-end pt-2 md:pt-8 md:pr-2',
  },
  {
    id: 'gaming',
    displayWord: 'gaming',
    heading: 'gaming',
    copy: 'Late night lobbies, co-op chaos, and story games when they actually grab me.',
    items: [
      'Fortnite',
      'CS2',
      'Watch Dogs 2',
      'Phasmophobia',
      'Escape the Backrooms',
      'Roblox',
      'Stray',
    ],
    palette: SCENE_PALETTES[1],
    giantAlignClass: 'items-end justify-start pb-8 md:pb-6 md:pl-2',
  },
  {
    id: 'music',
    displayWord: 'music',
    heading: 'music',
    copy: 'Whatever sounds good really. Lots of breakcore and jungle, atmospheric udie-style tracks, puresnow, and other chill stuff.',
    items: ['breakcore', 'jungle', 'puresnow', 'udiennx', 'chill'],
    palette: SCENE_PALETTES[2],
    giantAlignClass: 'items-center justify-center',
  },
  {
    id: 'photography',
    displayWord: 'photography',
    heading: 'photography',
    copy: 'Anything that looks cool. Portraits, empty streets, cars, night walks, and long exposures.',
    items: ['portraits', 'streets', 'cars', 'night', 'long exposure'],
    palette: SCENE_PALETTES[3],
    giantAlignClass: 'items-start justify-center pt-2 md:pt-10',
  },
] as const

export interface SceneComponentProps {
  scene: SceneSpec
  active: boolean
  reducedMotion: boolean
  cursorEnabled: boolean
}

export function SceneGiantTitle({ scene }: { scene: SceneSpec }) {
  return (
    <div
      data-scene-layer="back"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 flex select-none overflow-x-clip overflow-y-visible ${scene.giantAlignClass}`}
    >
      <div
        data-scene-giant-velocity
        className="overflow-x-clip overflow-y-visible origin-center will-change-transform"
      >
        <span
          data-scene-giant
          className="relative block pt-[0.1em] pb-[0.25em] font-display text-[clamp(5.25rem,21vw,24rem)] leading-[0.82] tracking-[0.02em] whitespace-nowrap will-change-transform"
          style={{
            color: 'rgba(244, 244, 240, 0.2)',
          }}
        >
          {scene.displayWord}
        </span>
      </div>
    </div>
  )
}

export function SceneHeading({
  heading,
  size = 'default',
}: {
  heading: string
  size?: 'default' | 'compact'
}) {
  const sizeClass =
    size === 'compact'
      ? 'text-[clamp(2.15rem,3.95vw,3.55rem)] leading-[0.9]'
      : 'text-[clamp(2.5rem,5.4vw,4.85rem)] leading-[0.88]'
  return (
    <div
      data-scene-heading-velocity
      className="overflow-x-clip overflow-y-visible origin-left will-change-transform"
    >
      <h2
        data-scene-heading
        className={`pb-[0.18em] -mb-[0.18em] font-display ${sizeClass} tracking-[0.015em] text-ink will-change-transform`}
      >
        {heading}
      </h2>
    </div>
  )
}

export function SceneIndexLabel({
  label,
  className = 'mb-3',
}: {
  label: string
  className?: string
}) {
  return (
    <div
      data-scene-layer="front"
      data-scene-index
      className={`${className} flex items-center justify-between gap-3 will-change-transform`}
    >
      <div className="flex items-center gap-3">
        <span
          className="font-display text-xs font-bold tabular-nums tracking-[0.16em] text-accent"
          style={{ fontVariationSettings: '"wght" 700' }}
        >
          {label}
        </span>
        <span aria-hidden="true" className="h-px w-8 bg-ink/25" />
      </div>
    </div>
  )
}

export function DottedItemsLine({ items }: { items: readonly string[] }) {
  return (
    <p
      className="font-display text-xs font-bold leading-relaxed tracking-[0.03em] text-ink/90 sm:text-[0.875rem]"
      style={{ fontVariationSettings: '"wght" 700' }}
    >
      {items.map((item, idx) => (
        <span key={item}>
          {idx > 0 && (
            <span aria-hidden="true" className="mx-1.5 text-accent">
              ·
            </span>
          )}
          <span>{item}</span>
        </span>
      ))}
    </p>
  )
}
