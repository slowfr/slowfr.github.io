import type Lenis from 'lenis'

let activeLenis: Lenis | null = null

export function setActiveLenis(instance: Lenis | null): void {
  activeLenis = instance
}

export function getLenis(): Lenis | null {
  return activeLenis
}

export function clearActiveLenis(instance: Lenis): void {
  if (activeLenis === instance) {
    activeLenis = null
  }
}
