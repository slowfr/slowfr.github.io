export const LANYARD_USER_ID = '805446922901913641'
export const LANYARD_API_URL = `https://api.lanyard.rest/v1/users/${LANYARD_USER_ID}`
export const LANYARD_WS_URL = 'wss://api.lanyard.rest/socket'

export type DiscordPresenceStatus = 'online' | 'idle' | 'dnd' | 'offline'

export interface LanyardSpotifyTrack {
  trackId: string
  song: string
  artist: string
  album: string
  albumArtUrl: string | null
  startMs: number
  endMs: number
  trackUrl: string
}

export interface LanyardGameActivity {
  name: string
  details: string | null
  state: string | null
}

export interface LanyardUserProfile {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
  decorationUrl: string | null
  guildTag: string | null
}

export interface LanyardSnapshot {
  loaded: boolean
  user: LanyardUserProfile
  status: DiscordPresenceStatus
  platforms: string[]
  customStatus: string | null
  gameActivity: LanyardGameActivity | null
  spotify: LanyardSpotifyTrack | null
}

export const EMPTY_LANYARD: LanyardSnapshot = {
  loaded: false,
  user: {
    id: LANYARD_USER_ID,
    username: 'numaiambere',
    displayName: 'vix2powered',
    avatarUrl: null,
    decorationUrl: null,
    guildTag: null,
  },
  status: 'offline',
  platforms: [],
  customStatus: null,
  gameActivity: null,
  spotify: null,
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function buildDiscordAvatarUrl(
  userId: string,
  avatarHash: string | null,
): string | null {
  if (!userId || !avatarHash) return null
  const ext = avatarHash.startsWith('a_') ? 'gif' : 'webp'
  return `https://cdn.discordapp.com/avatars/${encodeURIComponent(userId)}/${encodeURIComponent(avatarHash)}.${ext}?size=128`
}

export function buildDiscordDecorationUrl(asset: string | null): string | null {
  if (!asset) return null
  return `https://cdn.discordapp.com/avatar-decoration-presets/${encodeURIComponent(asset)}.png?size=96&passthrough=false`
}

export function normalizeDiscordStatus(value: unknown): DiscordPresenceStatus {
  if (value === 'online' || value === 'idle' || value === 'dnd' || value === 'offline') {
    return value
  }
  return 'offline'
}

export function getDiscordStatusMeta(status: DiscordPresenceStatus): {
  label: string
  color: string
} {
  switch (status) {
    case 'online':
      return { label: 'Online', color: '#23a55a' }
    case 'idle':
      return { label: 'Idle', color: '#f0b232' }
    case 'dnd':
      return { label: 'DND', color: '#f23f43' }
    case 'offline':
      return { label: 'Offline', color: '#71717a' }
  }
}

export function parseLanyardResponse(payload: unknown): LanyardSnapshot {
  const root = asRecord(payload)
  if (!root) return EMPTY_LANYARD

  // REST wraps payload in { success, data }; WebSocket INIT_STATE/PRESENCE_UPDATE uses `d` directly
  const data =
    asRecord(root.data) ?? (asRecord(root.discord_user) ? root : null)
  if (!data) return EMPTY_LANYARD

  const rawUser = asRecord(data.discord_user)
  const id = asNonEmptyString(rawUser?.id) ?? LANYARD_USER_ID
  const username = asNonEmptyString(rawUser?.username) ?? 'numaiambere'
  const displayName =
    asNonEmptyString(rawUser?.global_name) ??
    asNonEmptyString(rawUser?.display_name) ??
    username
  const avatarHash = asNonEmptyString(rawUser?.avatar)
  const decorationObj = asRecord(rawUser?.avatar_decoration_data)
  const decorationAsset = asNonEmptyString(decorationObj?.asset)
  const primaryGuild = asRecord(rawUser?.primary_guild)
  const guildTag =
    primaryGuild?.identity_enabled === true
      ? asNonEmptyString(primaryGuild?.tag)
      : null

  const platforms: string[] = []
  if (data.active_on_discord_desktop === true) platforms.push('Desktop')
  if (data.active_on_discord_mobile === true) platforms.push('Mobile')
  if (data.active_on_discord_web === true) platforms.push('Web')

  const rawActivities = Array.isArray(data.activities) ? data.activities : []
  let customStatus: string | null = null
  let gameActivity: LanyardGameActivity | null = null

  for (const item of rawActivities) {
    const act = asRecord(item)
    if (!act) continue
    if (act.type === 4 && !customStatus) {
      customStatus = asNonEmptyString(act.state)
    } else if (act.type === 0 && !gameActivity) {
      const name = asNonEmptyString(act.name)
      if (name) {
        gameActivity = {
          name,
          details: asNonEmptyString(act.details),
          state: asNonEmptyString(act.state),
        }
      }
    }
  }

  let spotify: LanyardSpotifyTrack | null = null
  const rawSpotify = asRecord(data.spotify)
  if (data.listening_to_spotify === true && rawSpotify) {
    const trackId = asNonEmptyString(rawSpotify.track_id)
    const song = asNonEmptyString(rawSpotify.song)
    const artist = asNonEmptyString(rawSpotify.artist)
    const timestamps = asRecord(rawSpotify.timestamps)
    const startMs = asFiniteNumber(timestamps?.start)
    const endMs = asFiniteNumber(timestamps?.end)

    if (trackId && song && artist && startMs !== null && endMs !== null && endMs > startMs) {
      spotify = {
        trackId,
        song,
        artist,
        album: asNonEmptyString(rawSpotify.album) ?? '',
        albumArtUrl: asNonEmptyString(rawSpotify.album_art_url),
        startMs,
        endMs,
        trackUrl: `https://open.spotify.com/track/${encodeURIComponent(trackId)}`,
      }
    }
  }

  return {
    loaded: true,
    user: {
      id,
      username,
      displayName,
      avatarUrl: buildDiscordAvatarUrl(id, avatarHash),
      decorationUrl: buildDiscordDecorationUrl(decorationAsset),
      guildTag,
    },
    status: normalizeDiscordStatus(data.discord_status),
    platforms,
    customStatus,
    gameActivity,
    spotify,
  }
}

export function formatTrackDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export interface SpotifyProgressState {
  elapsedLabel: string
  durationLabel: string
  progressRatio: number
}

export function calculateSpotifyProgress(
  startMs: number,
  endMs: number,
  nowMs: number,
): SpotifyProgressState {
  const durationMs = Math.max(1000, endMs - startMs)
  const clampedElapsedMs = Math.min(durationMs, Math.max(0, nowMs - startMs))
  return {
    elapsedLabel: formatTrackDuration(clampedElapsedMs / 1000),
    durationLabel: formatTrackDuration(durationMs / 1000),
    progressRatio: Math.min(1, Math.max(0, clampedElapsedMs / durationMs)),
  }
}
