import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  extractSpotifyEmbedPreviewUrl,
  isValidSpotifyTrackId,
  type SpotifyPreviewResolution,
} from './src/utils/spotifyPreview.ts'
import {
  buildDiscordWebhookPayload,
  isValidDiscordWebhookUrl,
  type SubmissionApiResponse,
  validateSubmissionDraft,
} from './src/utils/submissions.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 3000
const CACHE_TTL_MS = 30 * 60 * 1000
const MAX_CACHE_ENTRIES = 200
const SUBMISSION_WINDOW_MS = 10 * 60 * 1000
const SUBMISSION_MAX_PER_WINDOW = 8

interface CachedPreviewEntry {
  result: SpotifyPreviewResolution
  expiresAt: number
}

const previewCache = new Map<string, CachedPreviewEntry>()
const submissionRateBuckets = new Map<string, number[]>()

function isSubmissionRateLimited(clientKey: string, nowMs: number): boolean {
  const recent = (submissionRateBuckets.get(clientKey) ?? []).filter(
    (ts) => nowMs - ts < SUBMISSION_WINDOW_MS,
  )
  if (recent.length >= SUBMISSION_MAX_PER_WINDOW) {
    submissionRateBuckets.set(clientKey, recent)
    return true
  }
  recent.push(nowMs)
  submissionRateBuckets.set(clientKey, recent)
  if (submissionRateBuckets.size > 500) {
    const oldestKey = submissionRateBuckets.keys().next().value
    if (oldestKey) submissionRateBuckets.delete(oldestKey)
  }
  return false
}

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

async function startServer() {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    next()
  })
  app.use(express.json({ limit: '16kb' }))

  app.get('/api/spotify-preview', async (req, res) => {
    const trackId =
      typeof req.query.trackId === 'string' ? req.query.trackId.trim() : ''

    if (!isValidSpotifyTrackId(trackId)) {
      res.status(400).json({ previewUrl: null, source: null })
      return
    }

    const cached = getCachedPreview(trackId)
    if (cached) {
      res.json(cached)
      return
    }

    const spotifyUrl = await resolveSpotifyEmbedPreview(trackId)
    const result: SpotifyPreviewResolution = {
      previewUrl: spotifyUrl,
      source: spotifyUrl ? 'spotify' : null,
    }
    setCachedPreview(trackId, result)
    res.json(result)
  })

  app.post('/api/submissions', async (req, res) => {
    const clientKey = req.ip || 'unknown'
    const nowMs = Date.now()
    if (isSubmissionRateLimited(clientKey, nowMs)) {
      res.status(429).json({
        ok: false,
        delivered: false,
        webhookConfigured: isValidDiscordWebhookUrl(process.env.DISCORD_WEBHOOK_URL),
        autoPinned: false,
        submission: null,
        error: 'Too many submissions. Try again in a few minutes.',
      } satisfies SubmissionApiResponse)
      return
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const honeypot = typeof body.website === 'string' ? body.website.trim() : ''
    if (honeypot.length > 0) {
      res.status(200).json({
        ok: true,
        delivered: false,
        webhookConfigured: isValidDiscordWebhookUrl(process.env.DISCORD_WEBHOOK_URL),
        autoPinned: false,
        submission: null,
      } satisfies SubmissionApiResponse)
      return
    }

    const validation = validateSubmissionDraft({
      kind: body.kind,
      message: body.message,
      songTitle: body.songTitle,
      artist: body.artist,
      link: body.link,
    })

    if (!validation.valid || !validation.data) {
      res.status(400).json({
        ok: false,
        delivered: false,
        webhookConfigured: isValidDiscordWebhookUrl(process.env.DISCORD_WEBHOOK_URL),
        autoPinned: false,
        submission: null,
        error: validation.error ?? 'Invalid submission.',
      } satisfies SubmissionApiResponse)
      return
    }

    const autoPinned = false
    const normalized = validation.data
    const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim() || ''
    const webhookConfigured = isValidDiscordWebhookUrl(webhookUrl)

    let delivered = false
    if (webhookConfigured) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 6000)
      try {
        const discordRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildDiscordWebhookPayload(normalized)),
          signal: controller.signal,
        })
        if (!discordRes.ok) {
          res.status(502).json({
            ok: false,
            delivered: false,
            webhookConfigured: true,
            autoPinned: false,
            submission: null,
            error: 'Discord webhook rejected the submission.',
          } satisfies SubmissionApiResponse)
          return
        }
        delivered = true
      } catch {
        res.status(502).json({
          ok: false,
          delivered: false,
          webhookConfigured: true,
          autoPinned: false,
          submission: null,
          error: 'Unable to reach Discord webhook right now.',
        } satisfies SubmissionApiResponse)
        return
      } finally {
        clearTimeout(timeout)
      }
    }

    res.status(200).json({
      ok: true,
      delivered,
      webhookConfigured,
      autoPinned,
      submission: {
        id: `local-${nowMs}`,
        kind: normalized.kind,
        message: normalized.message,
        songTitle: normalized.songTitle,
        artist: normalized.artist,
        link: normalized.link,
        featured: false,
        createdAtMs: nowMs,
      },
    } satisfies SubmissionApiResponse)
  })

  app.get('/.well-known/discord', (_req, res) => {
    const baseDir =
      process.env.NODE_ENV === 'production'
        ? path.resolve(__dirname, 'dist')
        : path.resolve(__dirname, 'public')
    res.type('text/plain').sendFile(path.join(baseDir, '.well-known', 'discord'))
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
    app.use(express.static(distDir, { dotfiles: 'allow' }))
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`)
  })
}

void startServer()
