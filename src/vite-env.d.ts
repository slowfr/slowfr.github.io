/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SPOTIFY_PREVIEW_API_URL?: string
  readonly VITE_SUBMISSIONS_API_URL?: string
  readonly VITE_AUTO_PIN_SUBMISSIONS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module 'virtual:pixel-gallery' {
  export interface PixelPhoto {
    id: string
    filename: string
    src: string
    camera: string
    specs: string
    date: string | null
    width: number | null
    height: number | null
  }

  export const pixelPhotos: PixelPhoto[]
}
