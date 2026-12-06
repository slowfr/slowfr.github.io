import type Lenis from 'lenis'

let activeLenis: Lenis | null = null
let scrollLockCount = 0

export function setActiveLenis(instance: Lenis | null): void {
  activeLenis = instance
  if (instance && scrollLockCount > 0) {
    instance.stop()
  }
}

export function getLenis(): Lenis | null {
  return activeLenis
}

export function clearActiveLenis(instance: Lenis): void {
  if (activeLenis === instance) {
    activeLenis = null
  }
}

export function lockLenisScroll(): void {
  scrollLockCount += 1
  activeLenis?.stop()
}

export function unlockLenisScroll(): void {
  scrollLockCount = Math.max(0, scrollLockCount - 1)
  if (scrollLockCount === 0) {
    activeLenis?.start()
  }
}
