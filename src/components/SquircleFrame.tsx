import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  buildSquircleSvgPath,
  DEFAULT_SQUIRCLE_EXPONENT,
} from '../utils/squircle'

interface SquircleFrameProps {
  as?: 'article' | 'div'
  cornerExtent: number
  exponent?: number
  borderColor?: string
  borderWidth?: number
  className?: string
  style?: CSSProperties
  children: ReactNode
  'data-testid'?: string
  'data-rank'?: number
  'data-average-color'?: string
  'data-playback'?: string
}

export function SquircleFrame({
  as = 'div',
  cornerExtent,
  exponent = DEFAULT_SQUIRCLE_EXPONENT,
  borderColor = 'rgba(244, 244, 240, 0.14)',
  borderWidth = 1.25,
  className = '',
  style,
  children,
  ...rest
}: SquircleFrameProps) {
  const hostRef = useRef<HTMLDivElement & HTMLElement>(null)
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  })

  useLayoutEffect(() => {
    const el = hostRef.current
    if (!el) return

    const measure = (entries?: ResizeObserverEntry[]) => {
      const borderBox = entries?.[0]?.borderBoxSize?.[0]
      let rawW: number
      let rawH: number
      if (borderBox) {
        rawW = borderBox.inlineSize
        rawH = borderBox.blockSize
      } else {
        const rect = el.getBoundingClientRect()
        rawW = rect.width
        rawH = rect.height
      }
      const w = Math.round(rawW * 100) / 100
      const h = Math.round(rawH * 100) / 100
      setSize((prev) =>
        Math.abs(prev.width - w) < 0.2 && Math.abs(prev.height - h) < 0.2
          ? prev
          : { width: w, height: h },
      )
    }

    measure()
    if (typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver((entries) => measure(entries))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const { outerPath, strokePath } = useMemo(() => {
    if (size.width <= 4 || size.height <= 4) {
      return { outerPath: '', strokePath: '' }
    }
    const strokeInset = Math.max(0.5, borderWidth * 0.55)
    return {
      outerPath: buildSquircleSvgPath({
        width: size.width,
        height: size.height,
        cornerExtent,
        exponent,
        inset: 0,
      }),
      strokePath: buildSquircleSvgPath({
        width: size.width,
        height: size.height,
        cornerExtent,
        exponent,
        inset: strokeInset,
      }),
    }
  }, [borderWidth, cornerExtent, exponent, size.height, size.width])

  const Tag = as

  const computedStyle: CSSProperties = {
    ...style,
    clipPath: outerPath ? `path("${outerPath}")` : undefined,
    borderRadius: outerPath ? undefined : `${Math.round(cornerExtent * 0.56)}px`,
  }

  return (
    <Tag
      ref={hostRef}
      {...rest}
      data-squircle-extent={cornerExtent}
      data-squircle-active={outerPath ? 'true' : 'false'}
      style={computedStyle}
      className={`relative overflow-hidden ${className}`}
    >
      {children}

      {strokePath ? (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${size.width} ${size.height}`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        >
          <path
            d={strokePath}
            fill="none"
            stroke={borderColor}
            strokeWidth={borderWidth}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : null}
    </Tag>
  )
}
