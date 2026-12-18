const TRACK_ID_RE = /^[A-Za-z0-9]{10,40}$/
const DISCORD_WEBHOOK_PATH_RE = /^\/api\/(?:v\d+\/)?webhooks\/\d+\/[A-Za-z0-9._-]+$/

const MAX_SUBMISSION_BODY_CHARS = 4096
const DEFAULT_ALLOWED_ORIGINS = ['https://slowfr.github.io']
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 8
const RATE_LIMIT_MAX_ENTRIES = 2000

// Best-effort in-memory rate limit bucket map.
// State is scoped per Worker isolate and is not a hard global guarantee.
const rateLimitBuckets = new Map()

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  })
}

function getAllowedPostOrigin(request, env) {
  const rawOrigin = request.headers.get('Origin')
  if (!rawOrigin) return null

  let parsed
  try {
    parsed = new URL(rawOrigin)
  } catch {
    return null
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }

  const normalized = parsed.origin
  if (DEFAULT_ALLOWED_ORIGINS.includes(normalized)) {
    return normalized
  }

  if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
    return normalized
  }

  const envOrigins = typeof env?.ALLOWED_ORIGIN === 'string' ? env.ALLOWED_ORIGIN : ''
  if (envOrigins) {
    for (const entry of envOrigins.split(',')) {
      const trimmed = entry.trim()
      if (!trimmed) continue
      try {
        if (new URL(trimmed).origin === normalized) {
          return normalized
        }
      } catch {
        // Ignore malformed ALLOWED_ORIGIN entries
      }
    }
  }

  return null
}

function buildSubmissionCorsHeaders(allowedOrigin) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin
  }
  return headers
}

function submissionJsonResponse(body, status = 200, allowedOrigin = null, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildSubmissionCorsHeaders(allowedOrigin),
      ...extraHeaders,
    },
  })
}

function checkRateLimit(request, nowMs) {
  const ip = (request.headers.get('CF-Connecting-IP') || 'unknown').trim() || 'unknown'
  const existing = rateLimitBuckets.get(ip)

  if (existing && nowMs < existing.resetAt) {
    if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
      return {
        limited: true,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
      }
    }
    existing.count += 1
    return { limited: false, retryAfterSec: 0 }
  }

  if (existing) {
    rateLimitBuckets.delete(ip)
  }

  if (rateLimitBuckets.size >= RATE_LIMIT_MAX_ENTRIES) {
    for (const [key, entry] of rateLimitBuckets) {
      if (nowMs >= entry.resetAt) {
        rateLimitBuckets.delete(key)
      }
    }
    while (rateLimitBuckets.size >= RATE_LIMIT_MAX_ENTRIES) {
      const oldestKey = rateLimitBuckets.keys().next().value
      if (oldestKey === undefined) break
      rateLimitBuckets.delete(oldestKey)
    }
  }

  rateLimitBuckets.set(ip, {
    count: 1,
    resetAt: nowMs + RATE_LIMIT_WINDOW_MS,
  })
  return { limited: false, retryAfterSec: 0 }
}

function normalizeSpotifyPreviewUrl(raw) {
  if (!raw) return null
  const unescaped = raw
    .replace(/\\u002F/gi, '/')
    .replace(/\\\//g, '/')
    .trim()
  try {
    const parsed = new URL(unescaped)
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'p.scdn.co') {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

function extractSpotifyEmbedPreviewUrl(html) {
  if (!html) return null

  const jsonMatch = html.match(
    /"audioPreview"\s*:\s*\{\s*"url"\s*:\s*"(https:[^"]+)"/,
  )
  if (jsonMatch && jsonMatch[1]) {
    const safeUrl = normalizeSpotifyPreviewUrl(jsonMatch[1])
    if (safeUrl) return safeUrl
  }

  const cdnMatch = html.match(
    /https:\/\/p\.scdn\.co\/mp3-preview\/[A-Za-z0-9_-]+(?:\?[^"'\\\s<]+)?/,
  )
  if (cdnMatch && cdnMatch[0]) {
    const safeUrl = normalizeSpotifyPreviewUrl(cdnMatch[0])
    if (safeUrl) return safeUrl
  }

  return null
}

function stripControlChars(raw) {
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

function normalizeSingleLine(raw) {
  if (typeof raw !== 'string') return ''
  return stripControlChars(raw).replace(/\s+/g, ' ').trim()
}

function normalizeMultiLine(raw) {
  if (typeof raw !== 'string') return ''
  return stripControlChars(raw)
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function isValidDiscordWebhookUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    const isDiscordHost =
      host === 'discord.com' ||
      host === 'discordapp.com' ||
      host === 'ptb.discord.com' ||
      host === 'canary.discord.com'
    return isDiscordHost && DISCORD_WEBHOOK_PATH_RE.test(parsed.pathname)
  } catch {
    return false
  }
}

function validateSubmissionPayload(body) {
  if (!body || (body.kind !== 'note' && body.kind !== 'song')) {
    return { valid: false, error: 'Choose either a note or a song recommendation.' }
  }

  if (body.kind === 'note') {
    const message = normalizeMultiLine(body.message)
    if (message.length < 2 || message.length > 280) {
      return { valid: false, error: 'Notes must be 2 to 280 characters.' }
    }
    return {
      valid: true,
      data: { kind: 'note', message, songTitle: null, artist: null, link: null },
    }
  }

  const songTitle = normalizeSingleLine(body.songTitle)
  const artist = normalizeSingleLine(body.artist)
  const message = normalizeMultiLine(body.message)
  const linkRaw = normalizeSingleLine(body.link)
  let link = null

  if (!songTitle || songTitle.length > 120) {
    return { valid: false, error: 'Add a valid track title (max 120 chars).' }
  }
  if (!artist || artist.length > 100) {
    return { valid: false, error: 'Add a valid artist name (max 100 chars).' }
  }
  if (message.length > 200) {
    return { valid: false, error: 'Song note stays under 200 characters.' }
  }
  if (linkRaw) {
    if (linkRaw.length > 240) {
      return { valid: false, error: 'Optional track link stays under 240 characters.' }
    }
    try {
      const parsed = new URL(linkRaw)
      if (parsed.protocol !== 'https:') {
        return { valid: false, error: 'Optional track link must start with https://' }
      }
      link = parsed.toString()
    } catch {
      return { valid: false, error: 'Optional track link must start with https://' }
    }
  }

  return {
    valid: true,
    data: { kind: 'song', message, songTitle, artist, link },
  }
}

function buildDiscordWebhookPayload(submission) {
  const neutralizeMentions = (value) => value.replace(/@(everyone|here)/gi, '@\u200b$1')
  if (submission.kind === 'note') {
    return {
      content: `**anonymous note**\n${neutralizeMentions(submission.message)}`,
      allowed_mentions: { parse: [] },
    }
  }
  const lines = [
    `**song rec**\n${neutralizeMentions(submission.songTitle)} — ${neutralizeMentions(submission.artist)}`,
  ]
  if (submission.message) lines.push(neutralizeMentions(submission.message))
  if (submission.link) lines.push(`<${submission.link}>`)
  return {
    content: lines.join('\n'),
    allowed_mentions: { parse: [] },
  }
}

async function handleSubmissionPost(request, env) {
  const allowedOrigin = getAllowedPostOrigin(request, env)
  if (!allowedOrigin) {
    return submissionJsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, null)
  }

  const rateLimit = checkRateLimit(request, Date.now())
  if (rateLimit.limited) {
    return submissionJsonResponse(
      { ok: false, error: 'Too many submissions. Please try again later.' },
      429,
      allowedOrigin,
      { 'Retry-After': String(rateLimit.retryAfterSec) },
    )
  }

  let rawText = ''
  try {
    rawText = await request.text()
  } catch {
    return submissionJsonResponse(
      { ok: false, error: 'Unable to read request body.' },
      400,
      allowedOrigin,
    )
  }

  if (rawText.length > MAX_SUBMISSION_BODY_CHARS) {
    return submissionJsonResponse(
      { ok: false, error: 'Payload too large.' },
      413,
      allowedOrigin,
    )
  }

  let body = null
  try {
    body = JSON.parse(rawText)
  } catch {
    return submissionJsonResponse(
      { ok: false, error: 'Invalid JSON payload.' },
      400,
      allowedOrigin,
    )
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return submissionJsonResponse(
      { ok: false, error: 'Invalid JSON payload.' },
      400,
      allowedOrigin,
    )
  }

  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    const nowMs = Date.now()
    return submissionJsonResponse(
      {
        ok: true,
        delivered: false,
        webhookConfigured: false,
        autoPinned: false,
        submission: {
          id: `worker-${nowMs}`,
          kind: body.kind === 'song' ? 'song' : 'note',
          message: '',
          songTitle: null,
          artist: null,
          link: null,
          featured: false,
          createdAtMs: nowMs,
        },
      },
      200,
      allowedOrigin,
    )
  }

  const validation = validateSubmissionPayload(body)
  if (!validation.valid) {
    return submissionJsonResponse(
      { ok: false, error: validation.error },
      400,
      allowedOrigin,
    )
  }

  const autoPinned = false
  const webhookUrl = typeof env?.DISCORD_WEBHOOK_URL === 'string' ? env.DISCORD_WEBHOOK_URL.trim() : ''
  const webhookConfigured = isValidDiscordWebhookUrl(webhookUrl)

  let delivered = false
  if (webhookConfigured) {
    try {
      const discordRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildDiscordWebhookPayload(validation.data)),
        signal: AbortSignal.timeout(6000),
      })
      if (!discordRes.ok) {
        return submissionJsonResponse(
          {
            ok: false,
            delivered: false,
            webhookConfigured: true,
            autoPinned: false,
            submission: null,
            error: 'Discord webhook rejected the submission.',
          },
          502,
          allowedOrigin,
        )
      }
      delivered = true
    } catch {
      return submissionJsonResponse(
        {
          ok: false,
          delivered: false,
          webhookConfigured: true,
          autoPinned: false,
          submission: null,
          error: 'Unable to reach Discord webhook right now.',
        },
        502,
        allowedOrigin,
      )
    }
  }

  const nowMs = Date.now()
  return submissionJsonResponse(
    {
      ok: true,
      delivered,
      webhookConfigured,
      autoPinned,
      submission: {
        id: `worker-${nowMs}`,
        ...validation.data,
        featured: false,
        createdAtMs: nowMs,
      },
    },
    200,
    allowedOrigin,
  )
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') {
      const requestedMethod = (request.headers.get('Access-Control-Request-Method') || '').toUpperCase()
      if (requestedMethod === 'POST' || url.pathname === '/submissions') {
        const allowedOrigin = getAllowedPostOrigin(request, env)
        if (!allowedOrigin) {
          return new Response(null, {
            status: 403,
            headers: buildSubmissionCorsHeaders(null),
          })
        }
        return new Response(null, {
          status: 204,
          headers: buildSubmissionCorsHeaders(allowedOrigin),
        })
      }
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    if (request.method === 'POST' && (url.pathname === '/submissions' || url.pathname === '/')) {
      return handleSubmissionPost(request, env)
    }

    if (request.method !== 'GET') {
      return jsonResponse({ previewUrl: null, source: null }, 405)
    }

    const trackId = (url.searchParams.get('trackId') || '').trim()

    if (!TRACK_ID_RE.test(trackId)) {
      return jsonResponse({ previewUrl: null, source: null }, 400)
    }

    try {
      const embedRes = await fetch(
        `https://open.spotify.com/embed/track/${encodeURIComponent(trackId)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml',
          },
          signal: AbortSignal.timeout(6000),
        },
      )

      if (!embedRes.ok) {
        return jsonResponse({ previewUrl: null, source: null }, 200, {
          'Cache-Control': 'public, max-age=120',
        })
      }

      const html = await embedRes.text()
      const previewUrl = extractSpotifyEmbedPreviewUrl(html)

      return jsonResponse(
        {
          previewUrl,
          source: previewUrl ? 'spotify' : null,
        },
        200,
        {
          'Cache-Control': previewUrl
            ? 'public, max-age=1800'
            : 'public, max-age=120',
        },
      )
    } catch {
      return jsonResponse({ previewUrl: null, source: null }, 200, {
        'Cache-Control': 'no-store',
      })
    }
  },
}
