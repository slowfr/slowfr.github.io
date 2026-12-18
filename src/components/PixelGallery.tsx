import { useGSAP } from '@gsap/react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { pixelPhotos, type PixelPhoto } from 'virtual:pixel-gallery'
import { Flip, gsap, ScrollTrigger } from '../lib/gsap'
import { lockLenisScroll, unlockLenisScroll } from '../lib/lenis'
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_STAGGER,
  PHOTO_GALLERY_MOTION,
  useReducedMotion,
} from '../lib/motion'
import { formatPhotoCounter, stepGalleryIndex } from '../utils/galleryCarousel'
import { KineticSectionHeading } from './KineticSectionHeading'
import { PhotoCarousel } from './PhotoCarousel'

type GalleryView = 'carousel' | 'grid'

export function PixelGallery() {
  const [view, setView] = useState<GalleryView>('carousel')
  const [activeIndex, setActiveIndex] = useState<number>(0)
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [isClosing, setIsClosing] = useState<boolean>(false)
  const [brokenGridIds, setBrokenGridIds] = useState<Record<string, true>>({})
  const [isDesktopMd, setIsDesktopMd] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  )
  const reducedMotion = useReducedMotion()

  const galleryRef = useRef<HTMLElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const overlayImgRef = useRef<HTMLImageElement>(null)
  const controlsRef = useRef<HTMLDivElement>(null)

  const pendingOpenFlipRef = useRef<Flip.FlipState | null>(null)
  const prevOpenIndexRef = useRef<number | null>(null)
  const closeTimelineRef = useRef<gsap.core.Timeline | null>(null)
  const refreshRafRef = useRef<number | null>(null)

  useEffect(() => {
    const mdMql = window.matchMedia('(min-width: 768px)')
    const onMdChange = () => setIsDesktopMd(mdMql.matches)
    onMdChange()
    mdMql.addEventListener('change', onMdChange)
    return () => {
      mdMql.removeEventListener('change', onMdChange)
    }
  }, [])

  useEffect(() => {
    return () => {
      closeTimelineRef.current?.kill()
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

  const handleOpenPhoto = useCallback(
    (index: number, imgEl: HTMLImageElement | null) => {
      closeTimelineRef.current?.kill()
      closeTimelineRef.current = null
      setIsClosing(false)

      if (!reducedMotion && imgEl) {
        pendingOpenFlipRef.current = Flip.getState(imgEl)
      } else {
        pendingOpenFlipRef.current = null
      }
      setActiveIndex(index)
      setOpenIndex(index)
    },
    [reducedMotion],
  )

  const stepLightbox = useCallback(
    (delta: number) => {
      if (pixelPhotos.length === 0 || isClosing) return
      setOpenIndex((prev) => {
        if (prev === null) return null
        const next = stepGalleryIndex(prev, delta, pixelPhotos.length)
        setActiveIndex(next)
        return next
      })
    },
    [isClosing],
  )

  const handleClosePhoto = useCallback(() => {
    if (openIndex === null || isClosing) return
    const photo = pixelPhotos[openIndex]
    const overlay = overlayRef.current
    const overlayImg = overlayImgRef.current

    if (reducedMotion || !overlay || !overlayImg || !photo) {
      setIsClosing(false)
      setOpenIndex(null)
      return
    }

    setIsClosing(true)
    gsap.killTweensOf([overlay, overlayImg])

    const imgRect = overlayImg.getBoundingClientRect()
    const destEl = galleryRef.current?.querySelector<HTMLImageElement>(
      `img[data-flip-id="${photo.id}"]`,
    )
    const destRect = destEl?.getBoundingClientRect() ?? null
    const destVisible = Boolean(
      destRect &&
        destRect.width > 0 &&
        destRect.height > 0 &&
        destRect.bottom > 0 &&
        destRect.top < window.innerHeight,
    )

    let targetX = 0
    let targetY = 0
    let targetScale = 0.96

    if (destVisible && destRect && imgRect.width > 0 && imgRect.height > 0) {
      targetX = destRect.left + destRect.width / 2 - (imgRect.left + imgRect.width / 2)
      targetY = destRect.top + destRect.height / 2 - (imgRect.top + imgRect.height / 2)
      targetScale = Math.min(1, Math.max(0.18, destRect.width / imgRect.width))
    }

    const tl = gsap.timeline({
      onComplete: () => {
        closeTimelineRef.current = null
        setIsClosing(false)
        setOpenIndex(null)
      },
    })
    closeTimelineRef.current = tl

    tl.to(
      overlayImg,
      {
        x: targetX,
        y: targetY,
        scale: targetScale,
        opacity: 0,
        duration: 0.22,
        ease: 'power3.inOut',
      },
      0,
    )
    tl.to(
      overlay,
      {
        opacity: 0,
        duration: 0.2,
        ease: 'power2.out',
      },
      0,
    )
  }, [openIndex, isClosing, reducedMotion])

  useEffect(() => {
    if (openIndex === null || isClosing) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    lockLenisScroll()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleClosePhoto()
      } else if (e.key === 'ArrowRight' && pixelPhotos.length > 0) {
        e.preventDefault()
        stepLightbox(1)
      } else if (e.key === 'ArrowLeft' && pixelPhotos.length > 0) {
        e.preventDefault()
        stepLightbox(-1)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      unlockLenisScroll()
      document.body.style.overflow = prevOverflow
    }
  }, [openIndex, isClosing, handleClosePhoto, stepLightbox])

  useGSAP(
    () => {
      const wasClosed = prevOpenIndexRef.current === null
      prevOpenIndexRef.current = openIndex

      if (openIndex === null || isClosing) return
      const state = pendingOpenFlipRef.current
      pendingOpenFlipRef.current = null

      if (overlayImgRef.current) {
        gsap.set(overlayImgRef.current, { clearProps: 'x,y,scale,opacity' })
      }

      if (reducedMotion) return

      if (wasClosed && overlayRef.current) {
        gsap.fromTo(
          overlayRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.2, ease: 'power2.out' },
        )
      }

      if (state && overlayImgRef.current) {
        Flip.from(state, {
          targets: overlayImgRef.current,
          duration: 0.34,
          ease: 'power3.out',
        })
      }
    },
    { scope: galleryRef, dependencies: [openIndex, reducedMotion] },
  )

  useGSAP(
    () => {
      if (view !== 'grid' || reducedMotion) return

      const figures = gsap.utils.toArray<HTMLElement>('[data-gallery-figure]')
      if (figures.length === 0) return

      figures.forEach((figure, idx) => {
        const frame = figure.querySelector<HTMLElement>('[data-gallery-frame]')
        const media = figure.querySelector<HTMLElement>('[data-gallery-media]')
        const colIdx = Number(figure.dataset.col ?? '0')
        const delay = isDesktopMd
          ? colIdx * MOTION_STAGGER.cards
          : Math.min(idx * 0.04, 0.16)

        if (frame) {
          gsap.fromTo(
            frame,
            {
              y: PHOTO_GALLERY_MOTION.revealOffsetY,
              opacity: 0.35,
            },
            {
              y: 0,
              opacity: 1,
              duration: MOTION_DURATION.reveal,
              delay,
              ease: MOTION_EASE.out,
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: figure,
                start: 'top 92%',
                once: true,
              },
            },
          )
        }

        if (media) {
          gsap.fromTo(
            media,
            { scale: PHOTO_GALLERY_MOTION.innerScaleStart },
            {
              scale: 1,
              duration: MOTION_DURATION.scene,
              delay,
              ease: MOTION_EASE.out,
              clearProps: 'transform',
              scrollTrigger: {
                trigger: figure,
                start: 'top 92%',
                once: true,
              },
            },
          )
        }

        const driftPercent = isDesktopMd
          ? colIdx === 0
            ? PHOTO_GALLERY_MOTION.parallaxEvenPercent
            : PHOTO_GALLERY_MOTION.parallaxOddPercent
          : PHOTO_GALLERY_MOTION.parallaxEvenPercent

        gsap.fromTo(
          figure,
          { yPercent: driftPercent },
          {
            yPercent: -driftPercent,
            ease: MOTION_EASE.scrub,
            scrollTrigger: {
              trigger: figure,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.65,
            },
          },
        )
      })

      ScrollTrigger.refresh()
    },
    { scope: galleryRef, dependencies: [view, isDesktopMd, reducedMotion], revertOnUpdate: true },
  )

  const openPhoto: PixelPhoto | null =
    openIndex !== null ? (pixelPhotos[openIndex] ?? null) : null

  const renderGridFigure = (photo: PixelPhoto, index: number) => {
    const hasMeta = Boolean(photo.specs || photo.date)
    const isBroken = Boolean(brokenGridIds[photo.id])
    const altText =
      [photo.camera, photo.specs].filter(Boolean).join(' · ') || `Photo ${index + 1}`
    return (
      <figure
        key={photo.id}
        data-gallery-figure=""
        data-col={index % 2 === 0 ? '0' : '1'}
        className="w-full"
      >
        <button
          type="button"
          data-gallery-frame=""
          onClick={(e) => {
            const img = e.currentTarget.querySelector('img')
            handleOpenPhoto(index, img)
          }}
          aria-label={`Open photo ${index + 1}${photo.date ? ` (${photo.date})` : ''}`}
          className="group block w-full cursor-zoom-in select-none overflow-hidden rounded-[3px] border border-ink/12 bg-obsidian"
        >
          {isBroken ? (
            <div className="flex aspect-[4/3] w-full select-none flex-col items-center justify-center gap-1 px-4 text-center">
              {photo.camera && (
                <p className="font-display text-sm text-ink">{photo.camera}</p>
              )}
              <p className="font-sans text-xs text-muted">{photo.filename}</p>
            </div>
          ) : (
            <div data-gallery-media="" className="w-full">
              <picture className="contents">
              <source
                type="image/avif"
                srcSet={`${photo.grid.avif} 800w, ${photo.full.avif} 2000w`}
                sizes="(min-width: 768px) 520px, 92vw"
              />
              <source
                type="image/webp"
                srcSet={`${photo.grid.webp} 800w, ${photo.full.webp} 2000w`}
                sizes="(min-width: 768px) 520px, 92vw"
              />
              <img
                src={photo.grid.jpeg}
                srcSet={`${photo.grid.jpeg} 800w, ${photo.full.jpeg} 2000w`}
                sizes="(min-width: 768px) 520px, 92vw"
                width={photo.grid.width}
                height={photo.grid.height}
                alt={altText}
                data-flip-id={photo.id}
                draggable={false}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={scheduleScrollTriggerRefresh}
                onError={() =>
                  setBrokenGridIds((prev) => ({ ...prev, [photo.id]: true }))
                }
                className={`h-auto w-full select-none [-webkit-user-drag:none] ${
                  reducedMotion
                    ? ''
                    : 'transition-transform duration-500 ease-out group-hover:scale-[1.015]'
                }`}
              />
            </picture>
            </div>
          )}
        </button>

        {hasMeta && (
          <figcaption className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-xs tabular-nums text-muted">
            <span className="font-display text-[11px] text-accent">
              {String(index + 1).padStart(2, '0')}
            </span>
            {photo.specs && <span>{photo.specs}</span>}
            {photo.specs && photo.date && (
              <span aria-hidden="true" className="text-ink/25">
                ·
              </span>
            )}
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
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-6 border-b border-ink/10 px-6 pb-8 md:px-12">
        <div>
          <KineticSectionHeading text="photos" />
          <p className="mt-3 font-sans text-sm text-muted sm:text-[1rem]">
            Shot on a Pixel 7 Pro.
          </p>
        </div>

        {pixelPhotos.length > 0 && (
          <div className="flex items-center gap-2" role="group" aria-label="Gallery view">
            <button
              type="button"
              onClick={() => setView('carousel')}
              aria-pressed={view === 'carousel'}
              className={`min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap rounded-[3px] border px-4 font-sans text-xs font-medium tracking-wide transition-colors duration-150 ${
                view === 'carousel'
                  ? 'border-accent/80 bg-accent/12 text-ink'
                  : 'border-ink/15 bg-obsidian/55 text-muted hover:border-ink/30 hover:text-ink'
              }`}
            >
              Carousel
            </button>
            <button
              type="button"
              onClick={() => setView('grid')}
              aria-pressed={view === 'grid'}
              className={`min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap rounded-[3px] border px-4 font-sans text-xs font-medium tracking-wide transition-colors duration-150 ${
                view === 'grid'
                  ? 'border-accent/80 bg-accent/12 text-ink'
                  : 'border-ink/15 bg-obsidian/55 text-muted hover:border-ink/30 hover:text-ink'
              }`}
            >
              Grid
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
      ) : view === 'carousel' ? (
        <PhotoCarousel
          photos={pixelPhotos}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onOpenPhoto={handleOpenPhoto}
          reducedMotion={reducedMotion}
          onImageLoad={scheduleScrollTriggerRefresh}
        />
      ) : isDesktopMd ? (
        <div className="mx-auto mt-10 flex w-full max-w-6xl items-start gap-7 px-6 md:px-12">
          <div className="flex flex-1 flex-col gap-7">
            {leftColumnPhotos.map(({ photo, index }) =>
              renderGridFigure(photo, index),
            )}
          </div>
          <div className="flex flex-1 flex-col gap-7">
            {rightColumnPhotos.map(({ photo, index }) =>
              renderGridFigure(photo, index),
            )}
          </div>
        </div>
      ) : (
        <div className="mx-auto mt-10 flex w-full max-w-6xl flex-col gap-7 px-6">
          {pixelPhotos.map((photo, index) => renderGridFigure(photo, index))}
        </div>
      )}

      {openPhoto && openIndex !== null && (
        <div
          ref={overlayRef}
          role="dialog"
          aria-modal="true"
          aria-label="Photo lightbox"
          data-testid="photo-lightbox"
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
          className={`fixed inset-0 z-50 flex flex-col bg-black/94 backdrop-blur-md ${
            isClosing ? 'pointer-events-none' : ''
          }`}
        >
          <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-8">
            <picture className="contents">
              <source
                type="image/avif"
                srcSet={`${openPhoto.grid.avif} 800w, ${openPhoto.full.avif} 2000w`}
                sizes="92vw"
              />
              <source
                type="image/webp"
                srcSet={`${openPhoto.grid.webp} 800w, ${openPhoto.full.webp} 2000w`}
                sizes="92vw"
              />
              <img
                ref={overlayImgRef}
                src={openPhoto.full.jpeg}
                srcSet={`${openPhoto.grid.jpeg} 800w, ${openPhoto.full.jpeg} 2000w`}
                sizes="92vw"
                width={openPhoto.full.width}
                height={openPhoto.full.height}
                alt={
                  [openPhoto.camera, openPhoto.specs].filter(Boolean).join(' · ') ||
                  `Photo ${(openIndex ?? 0) + 1}`
                }
                data-flip-id={openPhoto.id}
                draggable={false}
                decoding="async"
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full select-none [-webkit-user-drag:none] object-contain"
              />
            </picture>
          </div>

          <div
            ref={controlsRef}
            className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-line/70 px-6 py-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span
                data-testid="lightbox-counter"
                className="font-display text-xs tabular-nums text-ink"
              >
                {formatPhotoCounter(openIndex, pixelPhotos.length)}
              </span>
              {overlayMeta && (
                <>
                  <span aria-hidden="true" className="text-accent">
                    /
                  </span>
                  <span className="font-sans tabular-nums">{overlayMeta}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {pixelPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    data-testid="lightbox-prev"
                    onClick={() => stepLightbox(-1)}
                    aria-label="Previous photo in lightbox"
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[3px] border border-ink/15 bg-obsidian/70 px-4 font-sans text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/60 hover:text-accent"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    data-testid="lightbox-next"
                    onClick={() => stepLightbox(1)}
                    aria-label="Next photo in lightbox"
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[3px] border border-ink/15 bg-obsidian/70 px-4 font-sans text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/60 hover:text-accent"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="lightbox-close"
                autoFocus
                onClick={handleClosePhoto}
                aria-label="Close lightbox"
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[3px] border border-ink/15 bg-obsidian/70 px-4 font-sans text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/60 hover:text-accent"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
