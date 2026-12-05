const TRACK_ID_RE = /^[A-Za-z0-9]{10,40}$/

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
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

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    if (request.method !== 'GET') {
      return jsonResponse({ previewUrl: null, source: null }, 405)
    }

    const url = new URL(request.url)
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
