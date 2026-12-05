import {
  siDiscord,
  siInstagram,
  siSpotify,
  siTiktok,
} from 'simple-icons'
import type { SocialLink } from '../data/social'

function InstagramGlassIcon() {
  return (
    <div className="relative h-full w-full">
      {/* Solid vibrant back layer */}
      <div
        className="absolute inset-[4px] rounded-[13px]"
        style={{
          background:
            'linear-gradient(135deg, #f9ce34 0%, #ee2a7b 52%, #6228d7 100%)',
        }}
      />
      {/* Frosted glass front pane */}
      <div
        className="absolute inset-0 flex items-center justify-center rounded-[14px] border border-white/70"
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.14) 55%, rgba(255, 255, 255, 0.32) 100%)',
          backdropFilter: 'blur(6px) saturate(1.4)',
          WebkitBackdropFilter: 'blur(6px) saturate(1.4)',
          boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.85)',
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[24px] w-[24px]">
          <path d={siInstagram.path} fill="#ffffff" />
        </svg>
      </div>
    </div>
  )
}

function TikTokGlassIcon() {
  return (
    <div className="relative h-full w-full">
      {/* Aligned dark back layer with subtle dual cyan/crimson rim glow */}
      <div
        className="absolute inset-[4px] rounded-[13px]"
        style={{
          background:
            'radial-gradient(circle at 26% 24%, rgba(37, 244, 238, 0.42), transparent 58%), radial-gradient(circle at 74% 76%, rgba(254, 44, 85, 0.45), transparent 58%), #111114',
        }}
      />
      {/* Frosted glass front pane */}
      <div
        className="absolute inset-0 flex items-center justify-center rounded-[14px] border border-white/70"
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.1) 55%, rgba(255, 255, 255, 0.26) 100%)',
          backdropFilter: 'blur(6px) saturate(1.5)',
          WebkitBackdropFilter: 'blur(6px) saturate(1.5)',
          boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.85)',
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[23px] w-[23px] overflow-visible">
          <path
            d={siTiktok.path}
            fill="#25f4ee"
            transform="translate(-1, -0.7)"
            opacity="0.9"
          />
          <path
            d={siTiktok.path}
            fill="#fe2c55"
            transform="translate(1, 0.7)"
            opacity="0.9"
          />
          <path d={siTiktok.path} fill="#ffffff" />
        </svg>
      </div>
    </div>
  )
}

function DiscordGlassIcon() {
  return (
    <div className="relative h-full w-full">
      {/* Solid Discord blurple back layer */}
      <div
        className="absolute inset-[4px] rounded-[13px]"
        style={{
          background: 'linear-gradient(180deg, #7a8cff 0%, #5865f2 100%)',
        }}
      />
      {/* Frosted glass front pane */}
      <div
        className="absolute inset-0 flex items-center justify-center rounded-[14px] border border-white/70"
        style={{
          background:
            'linear-gradient(180deg, rgba(190, 200, 255, 0.42) 0%, rgba(145, 160, 255, 0.2) 55%, rgba(255, 255, 255, 0.36) 100%)',
          backdropFilter: 'blur(6px) saturate(1.5)',
          WebkitBackdropFilter: 'blur(6px) saturate(1.5)',
          boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.85)',
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[24px] w-[24px]">
          <path d={siDiscord.path} fill="#ffffff" />
        </svg>
      </div>
    </div>
  )
}

function SpotifyGlassIcon({ disabled }: { disabled: boolean }) {
  return (
    <div className={`relative h-full w-full ${disabled ? 'opacity-65' : ''}`}>
      {/* Solid Spotify emerald back layer */}
      <div
        className="absolute inset-[4px] rounded-[13px]"
        style={{
          background: 'linear-gradient(180deg, #3be477 0%, #1db954 100%)',
        }}
      />
      {/* Frosted glass front pane */}
      <div
        className="absolute inset-0 flex items-center justify-center rounded-[14px] border border-white/70"
        style={{
          background:
            'linear-gradient(180deg, rgba(185, 255, 210, 0.42) 0%, rgba(120, 240, 170, 0.2) 55%, rgba(255, 255, 255, 0.36) 100%)',
          backdropFilter: 'blur(6px) saturate(1.5)',
          WebkitBackdropFilter: 'blur(6px) saturate(1.5)',
          boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.85)',
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[24px] w-[24px]">
          <path d={siSpotify.path} fill="#ffffff" />
        </svg>
      </div>
    </div>
  )
}

export function SocialDockIcon({
  label,
  disabled,
}: {
  label: SocialLink['label']
  disabled: boolean
}) {
  switch (label) {
    case 'Instagram':
      return <InstagramGlassIcon />
    case 'TikTok':
      return <TikTokGlassIcon />
    case 'Discord':
      return <DiscordGlassIcon />
    case 'Spotify':
      return <SpotifyGlassIcon disabled={disabled} />
  }
}
