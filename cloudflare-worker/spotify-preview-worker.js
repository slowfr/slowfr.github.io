const TRACK_ID_RE = /^[A-Za-z0-9]{10,40}$/
const DISCORD_WEBHOOK_PATH_RE = /^\/api\/(?:v\d+\/)?webhooks\/\d+\/[A-Za-z0-9._-]+$/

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
  let body = null
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400)
  }

  const validation = validateSubmissionPayload(body)
  if (!validation.valid) {
    return jsonResponse({ ok: false, error: validation.error }, 400)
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
        return jsonResponse(
          {
            ok: false,
            delivered: false,
            webhookConfigured: true,
            autoPinned: false,
            submission: null,
            error: 'Discord webhook rejected the submission.',
          },
          502,
        )
      }
      delivered = true
    } catch {
      return jsonResponse(
        {
          ok: false,
          delivered: false,
          webhookConfigured: true,
          autoPinned: false,
          submission: null,
          error: 'Unable to reach Discord webhook right now.',
        },
        502,
      )
    }
  }

  const nowMs = Date.now()
  return jsonResponse({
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
  })
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    const url = new URL(request.url)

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
