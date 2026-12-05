export const CONTACT_EMAIL = 'fearfourever@emailthing.xyz'

export interface SocialLink {
  label: 'Instagram' | 'TikTok' | 'Discord' | 'Spotify'
  href: string | null
  copyText?: string
  dockLabel?: string
  dockHref?: string | null
  showInFooter?: boolean
}

export const socialLinks: SocialLink[] = [
  { label: 'Instagram', href: 'https://www.instagram.com/fearfourever' },
  { label: 'TikTok', href: 'https://www.tiktok.com/@numaiambere' },
  {
    label: 'Discord',
    href: null,
    copyText: 'numaiambere',
    dockLabel: 'Discord server',
    dockHref: 'https://discord.com/invite/CJAQaGzgxd',
  },
  {
    label: 'Spotify',
    href: 'https://open.spotify.com/playlist/2vQx6TWqYk9uhcmrMZCID1?si=a01abc302d31474e',
    dockLabel: 'Spotify playlist',
    showInFooter: false,
  },
]
