import { ChevronLeft, ChevronRight, Expand } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PixelPhoto } from 'virtual:pixel-gallery'
import {
  computeSwipeNavigationDelta,
  formatPhotoCounter,
  resolveCarouselAdjacentIndices,
  stepGalleryIndex,
  wrapGalleryIndex,
} from '../utils/galleryCarousel'

interface PhotoCarouselProps {
  photos: readonly PixelPhoto[]
  activeIndex: number
  onActiveIndexChange: (nextIndex: number) => void
  onOpenPhoto: (index: number, imgEl: HTMLImageElement | null) => void
  reducedMotion: boolean
  onImageLoad?: () => void
}

export function PhotoCarousel({
  photos,
  activeIndex,
  onActiveIndexChange,
  onOpenPhoto,
  reducedMotion,
  onImageLoad,
}: PhotoCarouselProps) {
  const [brokenIds, setBrokenIds] = useState<Record<string, true>>({})
  const stageImgRef = useRef<HTMLImageElement>(null)
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([])
  const dragStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null)
  const suppressNextClickRef = useRef(false)
  const hasInteractedRef = useRef(false)

  const total = photos.length
  const safeIndex = wrapGalleryIndex(activeIndex, total)
  const activePhoto = photos[safeIndex] ?? null
  const { prev: prevIndex, next: nextIndex } = resolveCarouselAdjacentIndices(
    safeIndex,
    total,
  )

  useEffect(() => {
    if (!hasInteractedRef.current) return
    const activeThumb = thumbRefs.current[safeIndex]
    activeThumb?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'nearest',
      inline: 'center',
    })
  }, [safeIndex, reducedMotion])

  if (!activePhoto) return null

  const goToIndex = (targetIndex: number) => {
    hasInteractedRef.current = true
    onActiveIndexChange(wrapGalleryIndex(targetIndex, total))
  }

  const stepBy = (delta: number) => {
    hasInteractedRef.current = true
    onActiveIndexChange(stepGalleryIndex(safeIndex, delta, total))
  }

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      stepBy(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      stepBy(-1)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
    }
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStartRef.current
    dragStartRef.current = null
    if (!start || start.pointerId !== e.pointerId) return

    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dx) > Math.abs(dy)) {
      const delta = computeSwipeNavigationDelta(dx)
      if (delta !== 0) {
        suppressNextClickRef.current = true
        stepBy(delta)
      }
    }
  }

  const handleStageClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      return
    }
    onOpenPhoto(safeIndex, stageImgRef.current)
  }

  const activeAlt = activePhoto.specs
    ? `${activePhoto.camera} · ${activePhoto.specs}`
    : activePhoto.camera
  const isBroken = Boolean(brokenIds[activePhoto.id])
  const preloadCandidates = [photos[prevIndex], photos[nextIndex]].filter(
    (item): item is PixelPhoto =>
      Boolean(item && item.id !== activePhoto.id),
  )

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Pixel 7 Pro photo carousel"
      onKeyDown={handleStageKeyDown}
      className="mx-auto mt-10 w-full max-w-6xl px-6 md:px-12"
    >
      <div className="relative select-none overflow-hidden rounded-[3px] border border-ink/10 bg-obsidian/80">
        <div className="relative flex h-[54vh] min-h-[320px] max-h-[640px] w-full items-center justify-center sm:h-[62vh]">
          <button
            type="button"
            data-testid="carousel-open-lightbox"
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              dragStartRef.current = null
            }}
            onClick={handleStageClick}
            aria-label={`Open photo ${safeIndex + 1} of ${total} in lightbox${
              activePhoto.date ? ` (${activePhoto.date})` : ''
            }`}
            className="group relative flex h-full w-full cursor-zoom-in select-none items-center justify-center p-3 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent sm:p-6"
          >
            {isBroken ? (
              <div className="flex h-full w-full select-none flex-col items-center justify-center gap-2 rounded-[3px] border border-line/70 bg-base/60 px-6 text-center">
                <p className="font-display text-sm text-ink">{activePhoto.camera}</p>
                <p className="font-sans text-xs text-muted">{activePhoto.filename}</p>
              </div>
            ) : (
              <img
                key={activePhoto.id}
                ref={stageImgRef}
                src={activePhoto.src}
                alt={activeAlt}
                data-flip-id={activePhoto.id}
                draggable={false}
                referrerPolicy="no-referrer"
                onLoad={onImageLoad}
                onError={() =>
                  setBrokenIds((prev) => ({ ...prev, [activePhoto.id]: true }))
                }
                className={`max-h-full max-w-full select-none [-webkit-user-drag:none] object-contain ${
                  reducedMotion
                    ? ''
                    : 'transition-transform duration-300 ease-out group-hover:scale-[1.01]'
                }`}
              />
            )}

            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-[3px] border border-ink/15 bg-base/80 text-muted opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 sm:right-4 sm:top-4"
            >
              <Expand className="h-4 w-4" />
            </span>
          </button>

          {total > 1 && (
            <>
              <button
                type="button"
                data-testid="carousel-prev"
                onClick={() => stepBy(-1)}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[3px] border border-ink/15 bg-base/75 text-ink backdrop-blur-sm transition-colors duration-150 hover:border-accent/65 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:left-4"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                data-testid="carousel-next"
                onClick={() => stepBy(1)}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[3px] border border-ink/15 bg-base/75 text-ink backdrop-blur-sm transition-colors duration-150 hover:border-accent/65 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:right-4"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Metadata + Counter + Thumbnail Strip */}
      <div className="mt-4 flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span
            data-testid="carousel-counter"
            className="font-display tabular-nums text-ink"
          >
            {formatPhotoCounter(safeIndex, total)}
          </span>
          <span aria-hidden="true" className="text-accent">
            /
          </span>
          <span className="font-sans">{activePhoto.camera}</span>
          {activePhoto.specs && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-sans tabular-nums">{activePhoto.specs}</span>
            </>
          )}
          {activePhoto.date && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-sans">{activePhoto.date}</span>
            </>
          )}
        </div>

        {total > 1 && (
          <div
            role="tablist"
            aria-label="Select photo"
            className="flex select-none items-center gap-2 overflow-x-auto py-0.5"
          >
            {photos.map((photo, index) => {
              const isSelected = index === safeIndex
              const thumbBroken = Boolean(brokenIds[photo.id])
              return (
                <button
                  key={photo.id}
                  ref={(el) => {
                    thumbRefs.current[index] = el
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`View photo ${index + 1} of ${total}`}
                  onClick={() => goToIndex(index)}
                  className={`relative h-11 w-14 shrink-0 cursor-pointer select-none overflow-hidden rounded-[3px] border bg-obsidian transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:h-12 sm:w-16 ${
                    isSelected
                      ? 'border-accent opacity-100'
                      : 'border-ink/15 opacity-60 hover:border-ink/40 hover:opacity-95'
                  }`}
                >
                  {thumbBroken ? (
                    <span className="flex h-full w-full select-none items-center justify-center font-display text-[10px] tabular-nums text-muted">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  ) : (
                    <img
                      src={photo.src}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenIds((prev) => ({ ...prev, [photo.id]: true }))
                      }
                      className="h-full w-full select-none [-webkit-user-drag:none] object-cover"
                    />
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Discreet offscreen preload of immediate neighbors for instant prev/next transitions */}
      <div className="hidden" aria-hidden="true">
        {preloadCandidates.map((neighbor) => (
          <img
            key={`preload-${neighbor.id}`}
            src={neighbor.src}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
          />
        ))}
      </div>
    </div>
  )
}
