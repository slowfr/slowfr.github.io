import {
  siDiscord,
  siInstagram,
  siSpotify,
  siTiktok,
} from 'simple-icons'
import type { SocialLink } from '../data/social'

const ICON_PATHS: Record<SocialLink['label'], string> = {
  Instagram: siInstagram.path,
  TikTok: siTiktok.path,
  Discord: siDiscord.path,
  Spotify: siSpotify.path,
}

export function SocialDockIcon({
  label,
  disabled,
}: {
  label: SocialLink['label']
  disabled: boolean
}) {
  const path = ICON_PATHS[label]

  return (
    <div
      className={`group relative flex h-full w-full items-center justify-center overflow-hidden rounded-[6px] border border-ink/14 bg-obsidian/80 transition-all duration-200 group-hover/dock:border-accent/65 group-hover/dock:bg-surface/95 ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      {/* Subtle duotone crimson atmosphere on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_100%,rgba(215,25,33,0.28),transparent_68%)] opacity-0 transition-opacity duration-200 group-hover/dock:opacity-100"
      />
      {/* Top specular hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ink/25 to-transparent opacity-65 transition-opacity duration-200 group-hover/dock:via-accent/70 group-hover/dock:opacity-100"
      />

      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="relative z-10 h-[20px] w-[20px] overflow-visible"
      >
        <path
          d={path}
          fill="#d71921"
          className="translate-x-0 translate-y-0 opacity-0 transition-all duration-200 group-hover/dock:translate-x-[1.2px] group-hover/dock:translate-y-[1.2px] group-hover/dock:opacity-85"
        />
        <path
          d={path}
          fill="currentColor"
          className="text-ink/80 transition-colors duration-200 group-hover/dock:text-ink"
        />
      </svg>
    </div>
  )
}
