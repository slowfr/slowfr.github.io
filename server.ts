import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  buildItunesPreviewSearchUrl,
  extractSpotifyEmbedPreviewUrl,
  isValidSpotifyTrackId,
  parseItunesPreviewResponse,
  type SpotifyPreviewResolution,
} from './src/utils/spotifyPreview.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 3000
const CACHE_TTL_MS = 30 * 60 * 1000
const MAX_CACHE_ENTRIES = 200

interface CachedPreviewEntry {
  result: SpotifyPreviewResolution
  expiresAt: number
}

const previewCache = new Map<string, CachedPreviewEntry>()

function getCachedPreview(key: string): SpotifyPreviewResolution | null {
  const hit = previewCache.get(key)
  if (!hit) return null
  if (Date.now() > hit.expiresAt) {
    previewCache.delete(key)
    return null
  }
  return hit.result
}

function setCachedPreview(key: string, result: SpotifyPreviewResolution): void {
  if (previewCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = previewCache.keys().next().value
    if (oldestKey) previewCache.delete(oldestKey)
  }
  previewCache.set(key, { result, expiresAt: Date.now() + CACHE_TTL_MS })
}

async function resolveSpotifyEmbedPreview(trackId: string): Promise<string | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(
      `https://open.spotify.com/embed/track/${encodeURIComponent(trackId)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      },
    )
    if (!res.ok) return null
    const html = await res.text()
    return extractSpotifyEmbedPreviewUrl(html)
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function resolveItunesPreview(
  song: string,
  artist: string,
): Promise<string | null> {
  if (!song.trim()) return null
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(buildItunesPreviewSearchUrl(song, artist), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const json: unknown = await res.json()
    return parseItunesPreviewResponse(json, song, artist)
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function startServer() {
  const app = express()

  app.get('/api/spotify-preview', async (req, res) => {
    const trackId =
      typeof req.query.trackId === 'string' ? req.query.trackId.trim() : ''
    const song = typeof req.query.song === 'string' ? req.query.song.trim() : ''
    const artist =
      typeof req.query.artist === 'string' ? req.query.artist.trim() : ''

    if (!isValidSpotifyTrackId(trackId)) {
      res.status(400).json({ previewUrl: null, source: null })
      return
    }

    const cacheKey = `${trackId}|${song.toLowerCase()}|${artist.toLowerCase()}`
    const cached = getCachedPreview(cacheKey)
    if (cached) {
      res.json(cached)
      return
    }

    const spotifyUrl = await resolveSpotifyEmbedPreview(trackId)
    if (spotifyUrl) {
      const result: SpotifyPreviewResolution = {
        previewUrl: spotifyUrl,
        source: 'spotify',
      }
      setCachedPreview(cacheKey, result)
      res.json(result)
      return
    }

    const itunesUrl = await resolveItunesPreview(song, artist)
    const result: SpotifyPreviewResolution = {
      previewUrl: itunesUrl,
      source: itunesUrl ? 'itunes' : null,
    }
    setCachedPreview(cacheKey, result)
    res.json(result)
  })

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.resolve(__dirname, 'dist')
    app.use(express.static(distDir))
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`)
  })
}

void startServer()
