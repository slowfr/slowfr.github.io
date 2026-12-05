/// <reference types="vite/client" />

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
