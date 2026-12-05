import { useGSAP } from '@gsap/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { pixelPhotos, type PixelPhoto } from 'virtual:pixel-gallery'
import { Draggable, Flip, gsap, ScrollTrigger } from '../lib/gsap'
import { getLenis } from '../lib/lenis'

type GalleryView = 'grid' | 'rail'

interface PendingCloseFlip {
  photoId: string
  state: Flip.FlipState
}

export function PixelGallery() {
  const [view, setView] = useState<GalleryView>('grid')
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [isDesktopMd, setIsDesktopMd] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  )
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  const galleryRef = useRef<HTMLElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const overlayImgRef = useRef<HTMLImageElement>(null)
  const controlsRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)

  const pendingOpenFlipRef = useRef<Flip.FlipState | null>(null)
  const pendingCloseFlipRef = useRef<PendingCloseFlip | null>(null)
  const refreshRafRef = useRef<number | null>(null)

  useEffect(() => {
    const motionMql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const mdMql = window.matchMedia('(min-width: 768px)')

    const onMotionChange = () => setReducedMotion(motionMql.matches)
    const onMdChange = () => setIsDesktopMd(mdMql.matches)

    onMotionChange()
    onMdChange()

    motionMql.addEventListener('change', onMotionChange)
    mdMql.addEventListener('change', onMdChange)
    return () => {
      motionMql.removeEventListener('change', onMotionChange)
      mdMql.removeEventListener('change', onMdChange)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (refreshRafRef.current !== null) {
        window.cancelAnimationFrame(refreshRafRef.current)
      }
    }
  }, [])

  const scheduleScrollTriggerRefresh = useCallback(() => {
    if (refreshRafRef.current !== null) return
    refreshRafRef.current = window.requestAnimationFrame(() => {
      refreshRafRef.current = null
      ScrollTrigger.refresh()
    })
  }, [])

  // Rail view Draggable
  useGSAP(
    () => {
      if (view !== 'rail' || pixelPhotos.length === 0) return
      const viewport = viewportRef.current
      const track = trackRef.current
      if (!viewport || !track) return

      const getBounds = () => ({
        minX: Math.min(0, viewport.clientWidth - track.offsetWidth),
        maxX: 0,
        minY: 0,
        maxY: 0,
      })

      const [draggable] = Draggable.create(track, {
        type: 'x',
        inertia: true,
        bounds: getBounds(),
        onPress() {
          gsap.killTweensOf(track)
        },
      })

      const syncBounds = () => {
        const bounds = getBounds()
        const currentX = Number(gsap.getProperty(track, 'x')) || 0
        if (currentX < bounds.minX) {
          gsap.set(track, { x: bounds.minX })
        } else if (currentX > 0) {
          gsap.set(track, { x: 0 })
        }
        draggable?.applyBounds(bounds)
      }

      const imgs = Array.from(track.querySelectorAll('img'))
      imgs.forEach((img) => img.addEventListener('load', syncBounds))
      window.addEventListener('resize', syncBounds)

      return () => {
        imgs.forEach((img) => img.removeEventListener('load', syncBounds))
        window.removeEventListener('resize', syncBounds)
        draggable?.kill()
        gsap.killTweensOf(track)
        gsap.set(track, { clearProps: 'x' })
      }
    },
    { scope: galleryRef, dependencies: [view] },
  )

  const handleOpenPhoto = (index: number, imgEl: HTMLImageElement | null) => {
    if (!reducedMotion && imgEl) {
      pendingOpenFlipRef.current = Flip.getState(imgEl)
    } else {
      pendingOpenFlipRef.current = null
    }
    setOpenIndex(index)
  }

  const handleClosePhoto = useCallback(() => {
    if (openIndex === null) return
    const photo = pixelPhotos[openIndex]
    const overlayImg = overlayImgRef.current

    if (!reducedMotion && photo && overlayImg) {
      pendingCloseFlipRef.current = {
        photoId: photo.id,
        state: Flip.getState(overlayImg),
      }
    } else {
      pendingCloseFlipRef.current = null
    }
    setOpenIndex(null)
  }, [openIndex, reducedMotion])

  // Pause/restore Lenis & keyboard navigation when lightbox is open
  useEffect(() => {
    if (openIndex === null) return

    const lenis = getLenis()
    const prevOverflow = document.body.style.overflow
    if (lenis) {
      lenis.stop()
    } else {
      document.body.style.overflow = 'hidden'
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleClosePhoto()
      } else if (e.key === 'ArrowRight' && pixelPhotos.length > 0) {
        e.preventDefault()
        setOpenIndex((prev) =>
          prev === null ? null : (prev + 1) % pixelPhotos.length,
        )
      } else if (e.key === 'ArrowLeft' && pixelPhotos.length > 0) {
        e.preventDefault()
        setOpenIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + pixelPhotos.length) % pixelPhotos.length,
        )
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (lenis) {
        lenis.start()
      } else {
        document.body.style.overflow = prevOverflow
      }
    }
  }, [openIndex, handleClosePhoto])

  // Flip open/close animations
  useGSAP(
    () => {
      if (openIndex !== null) {
        const state = pendingOpenFlipRef.current
        pendingOpenFlipRef.current = null
        if (!reducedMotion && state && overlayImgRef.current) {
          Flip.from(state, {
            targets: overlayImgRef.current,
            duration: 0.45,
            ease: 'power3.out',
          })
        }
        return
      }

      const pendingClose = pendingCloseFlipRef.current
      pendingCloseFlipRef.current = null
      if (!reducedMotion && pendingClose && galleryRef.current) {
        const target = galleryRef.current.querySelector<HTMLImageElement>(
          `img[data-flip-id="${pendingClose.photoId}"]`,
        )
        if (target) {
          Flip.from(pendingClose.state, {
            targets: target,
            duration: 0.45,
            ease: 'power3.out',
          })
        }
      }
    },
    { scope: galleryRef, dependencies: [openIndex, reducedMotion] },
  )

  const openPhoto: PixelPhoto | null =
    openIndex !== null ? (pixelPhotos[openIndex] ?? null) : null

  const renderGridFigure = (photo: PixelPhoto, index: number) => {
    const hasMeta = Boolean(photo.specs || photo.date)
    return (
      <figure key={photo.id} className="w-full">
        <button
          type="button"
          onClick={(e) => {
            const img = e.currentTarget.querySelector('img')
            handleOpenPhoto(index, img)
          }}
          aria-label={`Open photo ${index + 1}${photo.date ? ` (${photo.date})` : ''}`}
          className="group block w-full cursor-pointer select-none overflow-hidden rounded-card border border-line bg-surface"
        >
          <img
            src={photo.src}
            alt={photo.specs ? `${photo.camera} · ${photo.specs}` : photo.camera}
            data-flip-id={photo.id}
            loading="lazy"
            width={photo.width ?? undefined}
            height={photo.height ?? undefined}
            onLoad={scheduleScrollTriggerRefresh}
            className={`h-auto w-full ${
              reducedMotion
                ? ''
                : 'transition-transform duration-500 ease-out group-hover:scale-[1.015]'
            }`}
          />
        </button>

        {hasMeta && (
          <figcaption className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-muted">
            {photo.specs && <span>{photo.specs}</span>}
            {photo.date && <span>{photo.date}</span>}
          </figcaption>
        )}
      </figure>
    )
  }

  const leftColumnPhotos = pixelPhotos
    .map((photo, index) => ({ photo, index }))
    .filter(({ index }) => index % 2 === 0)
  const rightColumnPhotos = pixelPhotos
    .map((photo, index) => ({ photo, index }))
    .filter(({ index }) => index % 2 === 1)

  const overlayMeta = openPhoto
    ? [openPhoto.camera, openPhoto.specs, openPhoto.date]
        .filter((part): part is string => Boolean(part))
        .join(' · ')
    : ''

  return (
    <section
      ref={galleryRef}
      id="photos"
      className="scroll-mt-14 border-t border-line bg-base py-16 md:py-24"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-6 px-6 md:px-12">
        <div>
          <h2 className="font-display text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.9] tracking-tight text-ink">
            photos
          </h2>
          <p className="mt-3 font-sans text-base text-muted">
            Shot on a Pixel 7 Pro.
          </p>
        </div>

        {pixelPhotos.length > 0 && (
          <div className="flex items-center gap-2" role="group" aria-label="Gallery view">
            <button
              type="button"
              onClick={() => setView('grid')}
              aria-pressed={view === 'grid'}
              className={`min-h-[44px] cursor-pointer rounded-card border bg-surface px-4 font-sans text-sm transition-colors duration-150 ${
                view === 'grid'
                  ? 'border-accent text-accent'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setView('rail')}
              aria-pressed={view === 'rail'}
              className={`min-h-[44px] cursor-pointer rounded-card border bg-surface px-4 font-sans text-sm transition-colors duration-150 ${
                view === 'rail'
                  ? 'border-accent text-accent'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              Rail
            </button>
          </div>
        )}
      </div>

      {pixelPhotos.length === 0 ? (
        <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-24">
          <p className="font-sans text-sm text-muted">
            Photos going up soon. Portraits, streets, cars, night shots.
          </p>
        </div>
      ) : view === 'grid' ? (
        isDesktopMd ? (
          <div className="mx-auto mt-12 flex w-full max-w-6xl items-start gap-6 px-6 md:px-12">
            <div className="flex flex-1 flex-col gap-6">
              {leftColumnPhotos.map(({ photo, index }) =>
                renderGridFigure(photo, index),
              )}
            </div>
            <div className="flex flex-1 flex-col gap-6">
              {rightColumnPhotos.map(({ photo, index }) =>
                renderGridFigure(photo, index),
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto mt-12 flex w-full max-w-6xl flex-col gap-6 px-6">
            {pixelPhotos.map((photo, index) => renderGridFigure(photo, index))}
          </div>
        )
      ) : (
        <div
          ref={viewportRef}
          className="mt-12 w-full select-none overflow-hidden"
        >
          <div
            ref={trackRef}
            className="flex w-max touch-none select-none items-start gap-4 px-6 md:px-12"
          >
            {pixelPhotos.map((photo, index) => {
              const hasMeta = Boolean(photo.specs || photo.date)
              return (
                <figure key={photo.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      const img = e.currentTarget.querySelector('img')
                      handleOpenPhoto(index, img)
                    }}
                    aria-label={`Open photo ${index + 1}${photo.date ? ` (${photo.date})` : ''}`}
                    className="group block cursor-pointer select-none overflow-hidden rounded-card border border-line bg-surface"
                  >
                    <img
                      src={photo.src}
                      alt={
                        photo.specs
                          ? `${photo.camera} · ${photo.specs}`
                          : photo.camera
                      }
                      data-flip-id={photo.id}
                      draggable={false}
                      width={photo.width ?? undefined}
                      height={photo.height ?? undefined}
                      onLoad={scheduleScrollTriggerRefresh}
                      className={`h-[48vh] max-h-[480px] w-auto ${
                        reducedMotion
                          ? ''
                          : 'transition-transform duration-500 ease-out group-hover:scale-[1.015]'
                      }`}
                    />
                  </button>

                  {hasMeta && (
                    <figcaption className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-muted">
                      {photo.specs && <span>{photo.specs}</span>}
                      {photo.date && <span>{photo.date}</span>}
                    </figcaption>
                  )}
                </figure>
              )
            })}
          </div>
        </div>
      )}

      {openPhoto && (
        <div
          ref={overlayRef}
          role="dialog"
          aria-modal="true"
          aria-label="Photo"
          onClick={(e) => {
            const target = e.target as Node
            if (
              overlayImgRef.current?.contains(target) ||
              controlsRef.current?.contains(target)
            ) {
              return
            }
            handleClosePhoto()
          }}
          className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-md"
        >
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <img
              ref={overlayImgRef}
              src={openPhoto.src}
              alt={
                openPhoto.specs
                  ? `${openPhoto.camera} · ${openPhoto.specs}`
                  : openPhoto.camera
              }
              data-flip-id={openPhoto.id}
              className="max-h-full max-w-full object-contain"
            />
          </div>

          <div
            ref={controlsRef}
            className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 pb-6"
          >
            <p className="font-sans text-sm text-muted">{overlayMeta}</p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setOpenIndex((prev) =>
                    prev === null
                      ? null
                      : (prev - 1 + pixelPhotos.length) % pixelPhotos.length,
                  )
                }
                className="min-h-[44px] cursor-pointer rounded-card border border-line bg-surface px-4 font-sans text-sm text-ink transition-colors duration-150 hover:text-accent"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() =>
                  setOpenIndex((prev) =>
                    prev === null ? null : (prev + 1) % pixelPhotos.length,
                  )
                }
                className="min-h-[44px] cursor-pointer rounded-card border border-line bg-surface px-4 font-sans text-sm text-ink transition-colors duration-150 hover:text-accent"
              >
                Next
              </button>
              <button
                type="button"
                autoFocus
                onClick={handleClosePhoto}
                className="min-h-[44px] cursor-pointer rounded-card border border-line bg-surface px-4 font-sans text-sm text-ink transition-colors duration-150 hover:text-accent"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
