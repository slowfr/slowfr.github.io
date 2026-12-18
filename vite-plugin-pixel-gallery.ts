import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import exifr from 'exifr'
import sharp from 'sharp'
import type { Plugin } from 'vite'

const VIRTUAL_ID = 'virtual:pixel-gallery'
const RESOLVED_ID = `\0${VIRTUAL_ID}`
const IMAGE_RE = /\.(jpe?g|png|webp|avif)$/i
const GRID_WIDTH = 800
const FULL_WIDTH = 2000
const PIPELINE_VERSION = 'v1'

const EXIF_FIELDS = [
  'Model',
  'FocalLength',
  'FocalLengthIn35mmFormat',
  'FNumber',
  'ExposureTime',
  'ISO',
  'DateTimeOriginal',
  'ExifImageWidth',
  'ExifImageHeight',
] as const

export interface ExifPayload {
  Model?: unknown
  FocalLength?: unknown
  FocalLengthIn35mmFormat?: unknown
  FNumber?: unknown
  ExposureTime?: unknown
  ISO?: unknown
  DateTimeOriginal?: unknown
  ExifImageWidth?: unknown
  ExifImageHeight?: unknown
}

export interface PhotoFormatSources {
  avif: string
  webp: string
  jpeg: string
  width: number
  height: number
}

export interface PixelPhotoRecord {
  id: string
  filename: string
  src: string
  fullSrc: string
  grid: PhotoFormatSources
  full: PhotoFormatSources
  camera: string
  specs: string
  date: string | null
  width: number | null
  height: number | null
}

interface GeneratedAssetEntry {
  assetFileName: string
  urlPath: string
  cacheFilePath: string
  contentType: string
}

interface CacheManifestEntry {
  origWidth: number
  origHeight: number
  gridWidth: number
  gridHeight: number
  fullWidth: number
  fullHeight: number
}

export function formatShutter(exposure?: number): string | null {
  if (!exposure || !Number.isFinite(exposure) || exposure <= 0) return null
  if (exposure >= 1) {
    return `${exposure.toFixed(1).replace(/\.0$/, '')}s`
  }
  return `1/${Math.round(1 / exposure)}s`
}

export function buildPhotoRecord(
  filename: string,
  index: number,
  exif: ExifPayload | null | undefined,
  variants?: {
    grid: PhotoFormatSources
    full: PhotoFormatSources
    origWidth?: number | null
    origHeight?: number | null
  },
): PixelPhotoRecord {
  const specs: string[] = []

  const rawFocal = exif?.FocalLengthIn35mmFormat ?? exif?.FocalLength
  if (typeof rawFocal === 'number' && Number.isFinite(rawFocal) && rawFocal > 0) {
    specs.push(`${Math.round(rawFocal)}mm`)
  }

  if (typeof exif?.FNumber === 'number' && Number.isFinite(exif.FNumber) && exif.FNumber > 0) {
    specs.push(`f/${exif.FNumber.toFixed(1).replace(/\.0$/, '')}`)
  }

  if (typeof exif?.ExposureTime === 'number') {
    const shutter = formatShutter(exif.ExposureTime)
    if (shutter) specs.push(shutter)
  }

  if (typeof exif?.ISO === 'number' && Number.isFinite(exif.ISO) && exif.ISO > 0) {
    specs.push(`ISO ${Math.round(exif.ISO)}`)
  }

  let date: string | null = null
  if (exif?.DateTimeOriginal instanceof Date && !Number.isNaN(exif.DateTimeOriginal.getTime())) {
    date = exif.DateTimeOriginal.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    })
  } else if (typeof exif?.DateTimeOriginal === 'string' || typeof exif?.DateTimeOriginal === 'number') {
    const parsed = new Date(exif.DateTimeOriginal)
    if (!Number.isNaN(parsed.getTime())) {
      date = parsed.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      })
    }
  }

  const exifWidth =
    typeof exif?.ExifImageWidth === 'number' && Number.isFinite(exif.ExifImageWidth)
      ? exif.ExifImageWidth
      : null
  const exifHeight =
    typeof exif?.ExifImageHeight === 'number' && Number.isFinite(exif.ExifImageHeight)
      ? exif.ExifImageHeight
      : null

  const width = variants?.origWidth ?? exifWidth
  const height = variants?.origHeight ?? exifHeight

  const camera =
    typeof exif?.Model === 'string' && exif.Model.trim().length > 0
      ? exif.Model.trim()
      : ''

  const encoded = encodeURIComponent(filename)
  const fallbackUrl = `/photos/${encoded}`
  const grid: PhotoFormatSources = variants?.grid ?? {
    avif: fallbackUrl,
    webp: fallbackUrl,
    jpeg: fallbackUrl,
    width: width ?? GRID_WIDTH,
    height: height ?? 600,
  }
  const full: PhotoFormatSources = variants?.full ?? {
    avif: fallbackUrl,
    webp: fallbackUrl,
    jpeg: fallbackUrl,
    width: width ?? FULL_WIDTH,
    height: height ?? 1500,
  }

  return {
    id: `photo-${index + 1}`,
    filename,
    src: grid.jpeg,
    fullSrc: full.jpeg,
    grid,
    full,
    camera,
    specs: specs.join(' · '),
    date,
    width,
    height,
  }
}

async function ensureResponsiveVariants(
  fullPath: string,
  filename: string,
  cacheDir: string,
): Promise<{
  grid: PhotoFormatSources
  full: PhotoFormatSources
  origWidth: number
  origHeight: number
  assets: GeneratedAssetEntry[]
}> {
  const inputBuffer = await fs.promises.readFile(fullPath)
  const hash = crypto
    .createHash('sha1')
    .update(PIPELINE_VERSION)
    .update(inputBuffer)
    .digest('hex')
    .slice(0, 8)
  const stem = path
    .parse(filename)
    .name.replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'photo'

  await fs.promises.mkdir(cacheDir, { recursive: true })
  const manifestPath = path.join(cacheDir, `${stem}-${hash}.json`)

  const makeAssetName = (sizeTag: '800' | '2000', ext: 'avif' | 'webp' | 'jpg') =>
    `${stem}-${hash}-${sizeTag}.${ext}`

  const assetSpecs: Array<{
    sizeTag: '800' | '2000'
    ext: 'avif' | 'webp' | 'jpg'
    contentType: string
  }> = [
    { sizeTag: '800', ext: 'avif', contentType: 'image/avif' },
    { sizeTag: '800', ext: 'webp', contentType: 'image/webp' },
    { sizeTag: '800', ext: 'jpg', contentType: 'image/jpeg' },
    { sizeTag: '2000', ext: 'avif', contentType: 'image/avif' },
    { sizeTag: '2000', ext: 'webp', contentType: 'image/webp' },
    { sizeTag: '2000', ext: 'jpg', contentType: 'image/jpeg' },
  ]

  let manifest: CacheManifestEntry | null = null
  if (fs.existsSync(manifestPath)) {
    const allCached = assetSpecs.every((s) =>
      fs.existsSync(path.join(cacheDir, makeAssetName(s.sizeTag, s.ext))),
    )
    if (allCached) {
      try {
        manifest = JSON.parse(
          await fs.promises.readFile(manifestPath, 'utf8'),
        ) as CacheManifestEntry
      } catch {
        manifest = null
      }
    }
  }

  if (!manifest) {
    const oriented = sharp(inputBuffer).rotate()
    const { data: orientedBuffer, info: orientedInfo } = await oriented
      .toBuffer({ resolveWithObject: true })

    const origWidth = orientedInfo.width
    const origHeight = orientedInfo.height
    const gridW = Math.min(GRID_WIDTH, origWidth)
    const gridH = Math.max(1, Math.round((origHeight / origWidth) * gridW))
    const fullW = Math.min(FULL_WIDTH, origWidth)
    const fullH = Math.max(1, Math.round((origHeight / origWidth) * fullW))

    const baseGrid = sharp(orientedBuffer).resize({
      width: GRID_WIDTH,
      withoutEnlargement: true,
    })
    const baseFull = sharp(orientedBuffer).resize({
      width: FULL_WIDTH,
      withoutEnlargement: true,
    })

    const [
      gridAvif,
      gridWebp,
      gridJpg,
      fullAvif,
      fullWebp,
      fullJpg,
    ] = await Promise.all([
      baseGrid.clone().avif({ quality: 52, effort: 4 }).toBuffer(),
      baseGrid.clone().webp({ quality: 76 }).toBuffer(),
      baseGrid.clone().jpeg({ quality: 80, mozjpeg: true }).toBuffer(),
      baseFull.clone().avif({ quality: 58, effort: 4 }).toBuffer(),
      baseFull.clone().webp({ quality: 82 }).toBuffer(),
      baseFull.clone().jpeg({ quality: 84, mozjpeg: true }).toBuffer(),
    ])

    const buffers: Record<string, Buffer> = {
      '800-avif': gridAvif,
      '800-webp': gridWebp,
      '800-jpg': gridJpg,
      '2000-avif': fullAvif,
      '2000-webp': fullWebp,
      '2000-jpg': fullJpg,
    }

    await Promise.all(
      assetSpecs.map((s) =>
        fs.promises.writeFile(
          path.join(cacheDir, makeAssetName(s.sizeTag, s.ext)),
          buffers[`${s.sizeTag}-${s.ext}`],
        ),
      ),
    )

    manifest = {
      origWidth,
      origHeight,
      gridWidth: gridW,
      gridHeight: gridH,
      fullWidth: fullW,
      fullHeight: fullH,
    }
    await fs.promises.writeFile(manifestPath, JSON.stringify(manifest))
  }

  const assets: GeneratedAssetEntry[] = assetSpecs.map((s) => {
    const name = makeAssetName(s.sizeTag, s.ext)
    return {
      assetFileName: `photos/${name}`,
      urlPath: `/photos/${name}`,
      cacheFilePath: path.join(cacheDir, name),
      contentType: s.contentType,
    }
  })

  return {
    origWidth: manifest.origWidth,
    origHeight: manifest.origHeight,
    grid: {
      avif: `/photos/${makeAssetName('800', 'avif')}`,
      webp: `/photos/${makeAssetName('800', 'webp')}`,
      jpeg: `/photos/${makeAssetName('800', 'jpg')}`,
      width: manifest.gridWidth,
      height: manifest.gridHeight,
    },
    full: {
      avif: `/photos/${makeAssetName('2000', 'avif')}`,
      webp: `/photos/${makeAssetName('2000', 'webp')}`,
      jpeg: `/photos/${makeAssetName('2000', 'jpg')}`,
      width: manifest.fullWidth,
      height: manifest.fullHeight,
    },
    assets,
  }
}

async function scanAndProcessPhotos(
  photosDir: string,
  cacheDir: string,
): Promise<{
  photos: PixelPhotoRecord[]
  assets: Map<string, GeneratedAssetEntry>
}> {
  const assets = new Map<string, GeneratedAssetEntry>()
  if (!fs.existsSync(photosDir)) {
    return { photos: [], assets }
  }

  const entries = await fs.promises.readdir(photosDir, { withFileTypes: true })
  const filenames = entries
    .filter((entry) => entry.isFile() && IMAGE_RE.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b))

  const photos = await Promise.all(
    filenames.map(async (filename, index) => {
      const fullPath = path.join(photosDir, filename)
      const [exif, processed] = await Promise.all([
        exifr
          .parse(fullPath, {
            pick: [...EXIF_FIELDS],
            gps: false,
          })
          .catch(() => null) as Promise<ExifPayload | null>,
        ensureResponsiveVariants(fullPath, filename, cacheDir),
      ])

      for (const asset of processed.assets) {
        assets.set(asset.urlPath, asset)
      }

      return buildPhotoRecord(filename, index, exif, {
        grid: processed.grid,
        full: processed.full,
        origWidth: processed.origWidth,
        origHeight: processed.origHeight,
      })
    }),
  )

  return { photos, assets }
}

export function pixelGalleryPlugin(): Plugin {
  const photosDir = path.resolve(process.cwd(), 'photos-original')
  const cacheDir = path.resolve(process.cwd(), 'node_modules/.cache/pixel-gallery')
  let assetMap = new Map<string, GeneratedAssetEntry>()
  let scanPromise: Promise<{
    photos: PixelPhotoRecord[]
    assets: Map<string, GeneratedAssetEntry>
  }> | null = null

  const ensureScan = async (force = false) => {
    if (!scanPromise || force) {
      scanPromise = scanAndProcessPhotos(photosDir, cacheDir).then((res) => {
        assetMap = res.assets
        return res
      })
    }
    return scanPromise
  }

  return {
    name: 'pixel-gallery',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID
      return undefined
    },
    async load(id) {
      if (id !== RESOLVED_ID) return undefined
      const { photos } = await ensureScan()
      return `export const pixelPhotos = ${JSON.stringify(photos)};`
    },
    async generateBundle() {
      const { assets } = await ensureScan()
      await Promise.all(
        Array.from(assets.values()).map(async (asset) => {
          const source = await fs.promises.readFile(asset.cacheFilePath)
          this.emitFile({
            type: 'asset',
            fileName: asset.assetFileName,
            source,
          })
        }),
      )
    },
    configureServer(server) {
      server.watcher.add(photosDir)

      server.middlewares.use(async (req, res, next) => {
        const reqPath = (req.url ?? '').split('?')[0]
        if (!reqPath.startsWith('/photos/')) {
          next()
          return
        }
        await ensureScan()
        const asset = assetMap.get(reqPath)
        if (!asset || !fs.existsSync(asset.cacheFilePath)) {
          next()
          return
        }
        res.setHeader('Content-Type', asset.contentType)
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        fs.createReadStream(asset.cacheFilePath).pipe(res)
      })

      const handlePhotoChange = (filePath: string) => {
        const resolved = path.resolve(filePath)
        if (!resolved.startsWith(photosDir + path.sep) && resolved !== photosDir) {
          return
        }
        scanPromise = null
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID)
        if (mod) {
          server.moduleGraph.invalidateModule(mod)
        }
        server.ws.send({ type: 'full-reload' })
      }

      server.watcher.on('add', handlePhotoChange)
      server.watcher.on('change', handlePhotoChange)
      server.watcher.on('unlink', handlePhotoChange)
    },
  }
}
