import { useEffect, useState } from 'react'
import { detectCursorInteractionsEnabled } from './scrollHeader'

export function useCursorInteractionsEnabled(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() =>
    detectCursorInteractionsEnabled(),
  )

  useEffect(() => {
    const sync = () => {
      const next = detectCursorInteractionsEnabled()
      setEnabled((prev) => (prev === next ? prev : next))
    }

    sync()

    const mqls =
      typeof window.matchMedia === 'function'
        ? [
            window.matchMedia('(hover: hover)'),
            window.matchMedia('(pointer: fine)'),
            window.matchMedia('(pointer: coarse)'),
          ]
        : []

    for (const mql of mqls) {
      mql.addEventListener('change', sync)
    }
    window.addEventListener('resize', sync, { passive: true })
    window.addEventListener('orientationchange', sync, { passive: true })

    return () => {
      for (const mql of mqls) {
        mql.removeEventListener('change', sync)
      }
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', sync)
    }
  }, [])

  return enabled
}
