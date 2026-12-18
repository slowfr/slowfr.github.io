import { Send } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { MOTION_DURATION, MOTION_EASE, useRevealOnScroll } from '../lib/motion'
import { KineticSectionHeading } from './KineticSectionHeading'
import {
  isSubmissionsRouteUnavailableStatus,
  resolveSubmissionsRequestUrl,
  SUBMISSION_LIMITS,
  validateSubmissionDraft,
  type SubmissionApiResponse,
  type SubmissionKind,
} from '../utils/submissions'

export function AnonymousInboxPanel() {
  const [kind, setKind] = useState<SubmissionKind>('note')
  const [message, setMessage] = useState<string>('')
  const [songTitle, setSongTitle] = useState<string>('')
  const [artist, setArtist] = useState<string>('')
  const [link, setLink] = useState<string>('')
  const [website, setWebsite] = useState<string>('')

  const [submitting, setSubmitting] = useState<boolean>(false)
  const [feedback, setFeedback] = useState<{
    tone: 'error' | 'success'
    text: string
  } | null>(null)

  const formRef = useRef<HTMLFormElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const messageFieldRef = useRef<HTMLDivElement>(null)
  const submitWrapRef = useRef<HTMLDivElement>(null)

  useRevealOnScroll({
    triggerRef: formRef,
    getItems: ({ isCoarse }) => [
      {
        target: formRef.current,
        from: { y: isCoarse ? 24 : 40, opacity: 0 },
        duration: isCoarse ? 0.55 : MOTION_DURATION.base,
        ease: MOTION_EASE.out,
        at: 0,
      },
      {
        target: [
          tabsRef.current,
          messageFieldRef.current,
          submitWrapRef.current,
        ],
        from: { y: isCoarse ? 14 : 18, opacity: 0 },
        duration: isCoarse ? 0.42 : 0.48,
        ease: MOTION_EASE.out,
        stagger: isCoarse ? 0.06 : 0.08,
        at: isCoarse ? 0.12 : 0.16,
      },
    ],
  })

  const submissionsEndpoint =
    typeof window !== 'undefined'
      ? resolveSubmissionsRequestUrl(
          window.location.hostname,
          import.meta.env?.VITE_SUBMISSIONS_API_URL,
          Boolean(import.meta.env?.DEV),
        )
      : null
  const isSubmissionsAvailable = Boolean(submissionsEndpoint)

  const activeMessageLimit =
    kind === 'note'
      ? SUBMISSION_LIMITS.noteMaxLength
      : SUBMISSION_LIMITS.songNoteMaxLength

  const handleKindChange = (nextKind: SubmissionKind) => {
    if (nextKind === kind) return
    setKind(nextKind)
    setFeedback(null)
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return

    const validation = validateSubmissionDraft({
      kind,
      message,
      songTitle: kind === 'song' ? songTitle : null,
      artist: kind === 'song' ? artist : null,
      link: kind === 'song' ? link : null,
    })

    if (!validation.valid || !validation.data) {
      setFeedback({
        tone: 'error',
        text: validation.error ?? 'Check your entry and try again.',
      })
      return
    }

    if (!submissionsEndpoint) {
      setFeedback({
        tone: 'error',
        text: 'notes are unavailable right now',
      })
      return
    }

    const normalized = validation.data

    setSubmitting(true)
    setFeedback(null)

    try {
      const res = await fetch(submissionsEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...normalized,
          website: website || undefined,
        }),
      })

      if (isSubmissionsRouteUnavailableStatus(res.status)) {
        setFeedback({
          tone: 'error',
          text: 'Relay endpoint is unavailable right now.',
        })
        return
      }

      const data = (await res.json().catch(() => null)) as SubmissionApiResponse | null

      if (!res.ok || !data?.ok) {
        setFeedback({
          tone: 'error',
          text: data?.error ?? 'Could not send submission right now.',
        })
        return
      }

      if (!data.delivered) {
        setFeedback({
          tone: 'error',
          text: 'Discord relay is not configured on the server yet.',
        })
        return
      }

      setMessage('')
      setSongTitle('')
      setArtist('')
      setLink('')
      setFeedback({
        tone: 'success',
        text: 'Sent anonymously to Discord.',
      })
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Network error while sending. Try again.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section
      id="notes"
      data-testid="anonymous-inbox-section"
      className="scroll-mt-14 border-t border-line bg-base py-16 md:py-24"
    >
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-8 px-6 md:px-12 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <KineticSectionHeading
            text="notes"
            className="whitespace-nowrap !text-[clamp(2.75rem,6.8vw,6.25rem)]"
          />
          <p className="mt-3 max-w-md font-sans text-sm text-muted sm:text-[1rem]">
            Drop an anonymous note or send a track recommendation.
          </p>
          <p className="mt-5 font-sans text-xs text-muted">
            Sent straight to Discord. No account or name needed.
          </p>
        </div>

        <form
          ref={formRef}
          onSubmit={(e) => {
            void handleSubmit(e)
          }}
          noValidate
          data-testid="anonymous-submission-form"
          className="editorial-plate rounded-[3px] p-5 sm:p-7 lg:col-span-7"
        >
          <div
            ref={tabsRef}
            role="tablist"
            aria-label="Submission kind"
            className="grid grid-cols-2 gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={kind === 'note'}
              data-testid="submission-tab-note"
              onClick={() => handleKindChange('note')}
              className={`min-h-[42px] cursor-pointer rounded-[3px] border px-3 font-sans text-xs font-medium tracking-wide transition-colors duration-150 ${
                kind === 'note'
                  ? 'border-accent/80 bg-accent/12 text-ink'
                  : 'border-ink/15 bg-obsidian/55 text-muted hover:border-ink/30 hover:text-ink'
              }`}
            >
              Anonymous note
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === 'song'}
              data-testid="submission-tab-song"
              onClick={() => handleKindChange('song')}
              className={`min-h-[42px] cursor-pointer rounded-[3px] border px-3 font-sans text-xs font-medium tracking-wide transition-colors duration-150 ${
                kind === 'song'
                  ? 'border-accent/80 bg-accent/12 text-ink'
                  : 'border-ink/15 bg-obsidian/55 text-muted hover:border-ink/30 hover:text-ink'
              }`}
            >
              Song rec
            </button>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none fixed -left-[9999px] h-px w-px overflow-hidden opacity-0"
          >
            <label htmlFor="submission-website">Website</label>
            <input
              id="submission-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className="mt-5 space-y-4">
            {kind === 'song' && (
              <>
                <div>
                  <label
                    htmlFor="submission-song-title"
                    className="block font-sans text-xs text-muted"
                  >
                    Track title
                  </label>
                  <input
                    id="submission-song-title"
                    data-testid="submission-song-title"
                    type="text"
                    value={songTitle}
                    onChange={(e) => setSongTitle(e.target.value)}
                    maxLength={SUBMISSION_LIMITS.songTitleMaxLength}
                    placeholder="Track name"
                    className="mt-1.5 min-h-[42px] w-full rounded-[3px] border border-ink/15 bg-obsidian/70 px-3 font-sans text-sm text-ink placeholder:text-muted/75 focus-visible:border-accent"
                  />
                </div>

                <div>
                  <label
                    htmlFor="submission-song-artist"
                    className="block font-sans text-xs text-muted"
                  >
                    Artist
                  </label>
                  <input
                    id="submission-song-artist"
                    data-testid="submission-song-artist"
                    type="text"
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                    maxLength={SUBMISSION_LIMITS.artistMaxLength}
                    placeholder="Artist name"
                    className="mt-1.5 min-h-[42px] w-full rounded-[3px] border border-ink/15 bg-obsidian/70 px-3 font-sans text-sm text-ink placeholder:text-muted/75 focus-visible:border-accent"
                  />
                </div>
              </>
            )}

            <div ref={messageFieldRef}>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="submission-message"
                  className="font-sans text-xs text-muted"
                >
                  {kind === 'note' ? 'Message' : 'Short note (optional)'}
                </label>
                <span
                  data-testid="submission-char-count"
                  className={`font-sans text-[11px] tabular-nums ${
                    message.length > activeMessageLimit ? 'text-accent-text' : 'text-muted/85'
                  }`}
                >
                  {message.length} / {activeMessageLimit}
                </span>
              </div>
              <textarea
                id="submission-message"
                data-testid="submission-message"
                rows={kind === 'note' ? 4 : 3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={activeMessageLimit + 20}
                placeholder={
                  kind === 'note'
                    ? 'Say whatever — no account or name needed.'
                    : 'Why this track fits or when to play it.'
                }
                className="mt-1.5 w-full resize-none rounded-[3px] border border-ink/15 bg-obsidian/70 px-3 py-2.5 font-sans text-sm leading-relaxed text-ink placeholder:text-muted/75 focus-visible:border-accent"
              />
            </div>

            {kind === 'song' && (
              <div>
                <label
                  htmlFor="submission-song-link"
                  className="block font-sans text-xs text-muted"
                >
                  Track link (optional)
                </label>
                <input
                  id="submission-song-link"
                  data-testid="submission-song-link"
                  type="url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  maxLength={SUBMISSION_LIMITS.linkMaxLength}
                  placeholder="https://open.spotify.com/track/..."
                  className="mt-1.5 min-h-[42px] w-full rounded-[3px] border border-ink/15 bg-obsidian/70 px-3 font-sans text-sm text-ink placeholder:text-muted/75 focus-visible:border-accent"
                />
              </div>
            )}
          </div>

          <div
            ref={submitWrapRef}
            className="mt-5 flex flex-wrap items-center justify-between gap-3"
          >
            <button
              type="submit"
              disabled={submitting || !isSubmissionsAvailable}
              data-testid="submission-submit"
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[3px] border border-accent/80 bg-accent/15 px-5 font-sans text-xs font-medium tracking-wide text-ink transition-colors duration-150 hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submitting ? 'Sending...' : 'Send anonymously'}</span>
            </button>
            {!isSubmissionsAvailable && (
              <p
                role="status"
                data-testid="submission-unavailable"
                className="font-sans text-xs text-muted"
              >
                notes are unavailable right now
              </p>
            )}
          </div>

          {feedback && (
            <p
              role="status"
              aria-live="polite"
              data-testid="submission-feedback"
              className={`mt-4 font-sans text-xs leading-relaxed ${
                feedback.tone === 'error' ? 'text-accent-text' : 'text-ink/90'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </form>
      </div>
    </section>
  )
}
