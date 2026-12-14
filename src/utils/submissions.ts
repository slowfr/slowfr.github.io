export type SubmissionKind = 'note' | 'song'

export const SUBMISSION_LIMITS = {
  noteMaxLength: 280,
  noteMinLength: 2,
  songTitleMaxLength: 120,
  artistMaxLength: 100,
  songNoteMaxLength: 200,
  linkMaxLength: 240,
  pinnedListLimit: 12,
} as const

export interface SubmissionDraft {
  kind: SubmissionKind
  message?: string | null
  songTitle?: string | null
  artist?: string | null
  link?: string | null
}

export interface NormalizedSubmission {
  kind: SubmissionKind
  message: string
  songTitle: string | null
  artist: string | null
  link: string | null
}

export interface SubmissionValidationResult {
  valid: boolean
  error: string | null
  data: NormalizedSubmission | null
}

export interface PinnedSubmissionItem {
  id: string
  kind: SubmissionKind
  message: string
  songTitle: string | null
  artist: string | null
  link: string | null
  featured: boolean
  createdAtMs: number
}

export interface SubmissionApiResponse {
  ok: boolean
  delivered: boolean
  webhookConfigured: boolean
  autoPinned: boolean
  submission: PinnedSubmissionItem | null
  error?: string
}

export function stripControlChars(raw: string): string {
  let out = ''
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i)
    if (
      code === 9 ||
      code === 10 ||
      code === 13 ||
      (code >= 32 && code !== 127)
    ) {
      out += raw[i]
    }
  }
  return out.replace(/\r\n/g, '\n')
}

export function normalizeSingleLine(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return ''
  return stripControlChars(raw).replace(/\s+/g, ' ').trim()
}

export function normalizeMultiLine(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return ''
  return stripControlChars(raw)
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function normalizeOptionalHttpsLink(
  raw: string | null | undefined,
): { link: string | null; valid: boolean } {
  const trimmed = normalizeSingleLine(raw)
  if (!trimmed) return { link: null, valid: true }
  if (trimmed.length > SUBMISSION_LIMITS.linkMaxLength) {
    return { link: null, valid: false }
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') {
      return { link: null, valid: false }
    }
    return { link: parsed.toString(), valid: true }
  } catch {
    return { link: null, valid: false }
  }
}

export function validateSubmissionDraft(
  draft: Partial<SubmissionDraft> | null | undefined,
): SubmissionValidationResult {
  if (!draft || (draft.kind !== 'note' && draft.kind !== 'song')) {
    return {
      valid: false,
      error: 'Choose either a note or a song recommendation.',
      data: null,
    }
  }

  if (draft.kind === 'note') {
    const message = normalizeMultiLine(draft.message)
    if (message.length < SUBMISSION_LIMITS.noteMinLength) {
      return {
        valid: false,
        error: 'Write at least 2 characters before sending.',
        data: null,
      }
    }
    if (message.length > SUBMISSION_LIMITS.noteMaxLength) {
      return {
        valid: false,
        error: `Notes stay under ${SUBMISSION_LIMITS.noteMaxLength} characters.`,
        data: null,
      }
    }
    return {
      valid: true,
      error: null,
      data: {
        kind: 'note',
        message,
        songTitle: null,
        artist: null,
        link: null,
      },
    }
  }

  const songTitle = normalizeSingleLine(draft.songTitle)
  const artist = normalizeSingleLine(draft.artist)
  const note = normalizeMultiLine(draft.message)
  const linkCheck = normalizeOptionalHttpsLink(draft.link)

  if (!songTitle) {
    return {
      valid: false,
      error: 'Add the track title.',
      data: null,
    }
  }
  if (songTitle.length > SUBMISSION_LIMITS.songTitleMaxLength) {
    return {
      valid: false,
      error: `Track title stays under ${SUBMISSION_LIMITS.songTitleMaxLength} characters.`,
      data: null,
    }
  }
  if (!artist) {
    return {
      valid: false,
      error: 'Add the artist name.',
      data: null,
    }
  }
  if (artist.length > SUBMISSION_LIMITS.artistMaxLength) {
    return {
      valid: false,
      error: `Artist name stays under ${SUBMISSION_LIMITS.artistMaxLength} characters.`,
      data: null,
    }
  }
  if (note.length > SUBMISSION_LIMITS.songNoteMaxLength) {
    return {
      valid: false,
      error: `Song note stays under ${SUBMISSION_LIMITS.songNoteMaxLength} characters.`,
      data: null,
    }
  }
  if (!linkCheck.valid) {
    return {
      valid: false,
      error: 'Optional track link must start with https://',
      data: null,
    }
  }

  return {
    valid: true,
    error: null,
    data: {
      kind: 'song',
      message: note,
      songTitle,
      artist,
      link: linkCheck.link,
    },
  }
}

export function isValidDiscordWebhookUrl(raw: string | null | undefined): boolean {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    const isDiscordHost =
      host === 'discord.com' ||
      host === 'discordapp.com' ||
      host === 'ptb.discord.com' ||
      host === 'canary.discord.com'
    if (!isDiscordHost) return false
    return /^\/api\/(?:v\d+\/)?webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(
      parsed.pathname,
    )
  } catch {
    return false
  }
}

export function buildDiscordWebhookPayload(submission: NormalizedSubmission): {
  content: string
  allowed_mentions: { parse: string[] }
} {
  const neutralizeMentions = (value: string) =>
    value.replace(/@(everyone|here)/gi, '@\u200b$1')

  if (submission.kind === 'note') {
    const safeBody = neutralizeMentions(submission.message)
    return {
      content: `**anonymous note**\n${safeBody}`,
      allowed_mentions: { parse: [] },
    }
  }

  const safeTitle = neutralizeMentions(submission.songTitle ?? '')
  const safeArtist = neutralizeMentions(submission.artist ?? '')
  const lines = [`**song rec**\n${safeTitle} — ${safeArtist}`]
  if (submission.message) {
    lines.push(neutralizeMentions(submission.message))
  }
  if (submission.link) {
    lines.push(`<${submission.link}>`)
  }
  return {
    content: lines.join('\n'),
    allowed_mentions: { parse: [] },
  }
}

export function normalizeConfiguredEndpointUrl(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return null
    }
    parsed.search = ''
    parsed.hash = ''
    return parsed.toString()
  } catch {
    return null
  }
}

export function resolveSubmissionsRequestUrl(
  hostname: string,
  configuredSubmissionsEndpoint?: string | null,
  configuredWorkerOriginEndpoint?: string | null,
): string | null {
  const direct = normalizeConfiguredEndpointUrl(configuredSubmissionsEndpoint)
  if (direct) return direct

  const normalizedHost = hostname.trim().toLowerCase()
  if (!normalizedHost) return null

  if (!normalizedHost.endsWith('.github.io')) {
    return '/api/submissions'
  }

  const sharedWorker = normalizeConfiguredEndpointUrl(configuredWorkerOriginEndpoint)
  if (sharedWorker) {
    try {
      const workerUrl = new URL(sharedWorker)
      workerUrl.pathname = '/submissions'
      return workerUrl.toString()
    } catch {
      return null
    }
  }

  return null
}

export function isAutoPinFlagEnabled(raw: string | boolean | null | undefined): boolean {
  if (typeof raw === 'boolean') return raw
  if (typeof raw !== 'string') return true
  const normalized = raw.trim().toLowerCase()
  if (!normalized) return true
  return normalized !== 'false' && normalized !== '0' && normalized !== 'off'
}

export function isSubmissionsRouteUnavailableStatus(status: number): boolean {
  return status === 404 || status === 405
}

export function mergePinnedSubmissions(
  livePinned: readonly PinnedSubmissionItem[],
  featuredSeeds: readonly PinnedSubmissionItem[],
  maxItems = SUBMISSION_LIMITS.pinnedListLimit,
): PinnedSubmissionItem[] {
  const seen = new Set<string>()
  const merged: PinnedSubmissionItem[] = []

  const pushUnique = (item: PinnedSubmissionItem) => {
    const dedupeKey =
      item.kind === 'song'
        ? `song:${(item.songTitle ?? '').toLowerCase()}:${(item.artist ?? '').toLowerCase()}`
        : `note:${item.message.toLowerCase()}`
    if (seen.has(dedupeKey)) return
    seen.add(dedupeKey)
    merged.push(item)
  }

  for (const item of livePinned) {
    if (merged.length >= maxItems) break
    pushUnique(item)
  }

  for (const item of featuredSeeds) {
    if (merged.length >= maxItems) break
    pushUnique(item)
  }

  return merged
}

export function parseFirestorePinnedDoc(
  id: string,
  raw: Record<string, unknown> | undefined,
): PinnedSubmissionItem | null {
  if (!raw || raw.pinned !== true) return null
  const kind = raw.kind === 'song' ? 'song' : raw.kind === 'note' ? 'note' : null
  if (!kind) return null

  const validation = validateSubmissionDraft({
    kind,
    message: typeof raw.message === 'string' ? raw.message : '',
    songTitle: typeof raw.songTitle === 'string' ? raw.songTitle : null,
    artist: typeof raw.artist === 'string' ? raw.artist : null,
    link: typeof raw.link === 'string' ? raw.link : null,
  })
  if (!validation.valid || !validation.data) return null

  const createdRaw = raw.createdAt
  let createdAtMs = 0
  if (typeof createdRaw === 'number' && Number.isFinite(createdRaw)) {
    createdAtMs = createdRaw
  } else if (typeof createdRaw === 'object' && createdRaw !== null) {
    const tsLike = createdRaw as { toMillis?: () => number; seconds?: number }
    if (typeof tsLike.toMillis === 'function') {
      createdAtMs = tsLike.toMillis()
    } else if (typeof tsLike.seconds === 'number') {
      createdAtMs = tsLike.seconds * 1000
    }
  }

  return {
    id,
    kind: validation.data.kind,
    message: validation.data.message,
    songTitle: validation.data.songTitle,
    artist: validation.data.artist,
    link: validation.data.link,
    featured: false,
    createdAtMs,
  }
}
