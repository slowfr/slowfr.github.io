import fs from 'node:fs'
import path from 'node:path'
import exifr from 'exifr'
import type { Plugin } from 'vite'

const VIRTUAL_ID = 'virtual:pixel-gallery'
const RESOLVED_ID = `\0${VIRTUAL_ID}`
const IMAGE_RE = /\.(jpe?g|png|webp|avif)$/i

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

export interface PixelPhotoRecord {
  id: string
  filename: string
  src: string
  camera: string
  specs: string
  date: string | null
  width: number | null
  height: number | null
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

  const width =
    typeof exif?.ExifImageWidth === 'number' && Number.isFinite(exif.ExifImageWidth)
      ? exif.ExifImageWidth
      : null
  const height =
    typeof exif?.ExifImageHeight === 'number' && Number.isFinite(exif.ExifImageHeight)
      ? exif.ExifImageHeight
      : null

  const camera =
    typeof exif?.Model === 'string' && exif.Model.trim().length > 0
      ? exif.Model.trim()
      : 'Pixel 7 Pro'

  return {
    id: `photo-${index + 1}`,
    filename,
    src: `/photos/${encodeURIComponent(filename)}`,
    camera,
    specs: specs.join(' · '),
    date,
    width,
    height,
  }
}

async function scanPhotos(photosDir: string): Promise<PixelPhotoRecord[]> {
  if (!fs.existsSync(photosDir)) {
    return []
  }

  const entries = await fs.promises.readdir(photosDir, { withFileTypes: true })
  const filenames = entries
    .filter((entry) => entry.isFile() && IMAGE_RE.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b))

  return Promise.all(
    filenames.map(async (filename, index) => {
      const fullPath = path.join(photosDir, filename)
      try {
        const exif = (await exifr.parse(fullPath, {
          pick: [...EXIF_FIELDS],
          gps: false,
        })) as ExifPayload | undefined
        return buildPhotoRecord(filename, index, exif)
      } catch {
        return buildPhotoRecord(filename, index, null)
      }
    }),
  )
}

export function pixelGalleryPlugin(): Plugin {
  const photosDir = path.resolve(process.cwd(), 'public/photos')

  return {
    name: 'pixel-gallery',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID
      return undefined
    },
    async load(id) {
      if (id !== RESOLVED_ID) return undefined
      const photos = await scanPhotos(photosDir)
      return `export const pixelPhotos = ${JSON.stringify(photos)};`
    },
    configureServer(server) {
      server.watcher.add(photosDir)

      const handlePhotoChange = (filePath: string) => {
        const resolved = path.resolve(filePath)
        if (!resolved.startsWith(photosDir + path.sep) && resolved !== photosDir) {
          return
        }
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID)
        if (mod) {
          server.moduleGraph.invalidateModule(mod)
        }
        server.ws.send({ type: 'full-reload' })
      }

      server.watcher.on('add', handlePhotoChange)
      server.watcher.on('unlink', handlePhotoChange)
    },
  }
}
