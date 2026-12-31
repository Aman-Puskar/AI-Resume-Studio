import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { downloadDescriptionResume, searchResumesByDescription } from '../services/resumeApi'
import { playReceiveSound, playSendSound } from '../services/chatSounds'
import { isResumeSelected } from '../resumeSelection'
import ChatComposer from './ChatComposer'
import Icon from './Icon'
import PdfFileIcon from './PdfFileIcon'
import TypewriterText from './TypewriterText'
import { useVoiceInput } from './useVoiceInput'

const SEARCH_LOADING_STEPS = [
  'Fetching uploaded resumes...',
  'Extracting candidate skills and experience...',
  'Filtering relevant candidate profiles...',
  'Comparing resumes with job requirements...',
  'Calculating resume match scores...',
  'Ranking candidates by relevance...',
]

function formatCell(value) {
  if (value === null || value === undefined || value === '') return '-'
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function formatScore(value) {
  if (value === null || value === undefined || value === '') return '-'
  const score = Number(value)
  if (!Number.isFinite(score)) return formatCell(value)
  return `${Math.round(score <= 1 ? score * 100 : score)}%`
}

function getScoreProgress(value) {
  if (value === null || value === undefined || value === '') return 0
  const rawScore = typeof value === 'string' && value.trim().endsWith('%')
    ? Number(value.trim().slice(0, -1))
    : Number(value)
  if (!Number.isFinite(rawScore)) return 0

  const percentage = rawScore <= 1 && !String(value).trim().endsWith('%')
    ? rawScore * 100
    : rawScore
  return Math.min(100, Math.max(0, Math.round(percentage)))
}

function formatTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatElapsedTime(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`
}

function ResponseTime({ message }) {
  const [now, setNow] = useState(() => performance.now())

  useEffect(() => {
    if (!message.isLoading) return undefined
    const interval = window.setInterval(() => setNow(performance.now()), 100)
    return () => window.clearInterval(interval)
  }, [message.isLoading])

  const elapsed = message.requestDurationMs
    ?? now - message.requestStartedAt
  const text = formatElapsedTime(elapsed)

  return (
    <span className="response-time" aria-label={`Response time ${text}`}>
      {text}
    </span>
  )
}

function CopyInputButton({ text }) {
  const [copyStatus, setCopyStatus] = useState('')

  useEffect(() => {
    if (!copyStatus) return undefined
    const timeout = window.setTimeout(() => setCopyStatus(''), 1800)
    return () => window.clearTimeout(timeout)
  }, [copyStatus])

  async function copyInput() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.')
      await navigator.clipboard.writeText(text)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  return (
    <button
      className={`message-copy-button${copyStatus ? ` is-${copyStatus}` : ''}`}
      type="button"
      onClick={copyInput}
      aria-label={copyStatus === 'copied' ? 'Copied message' : copyStatus === 'failed' ? 'Copy failed' : 'Copy message'}
      title={copyStatus === 'copied' ? 'Copied' : copyStatus === 'failed' ? 'Copy failed' : 'Copy message'}
    >
      <Icon name={copyStatus === 'copied' ? 'check' : 'copy'} size={15} />
      {copyStatus && <span role="status">{copyStatus === 'copied' ? 'Copied' : 'Copy failed'}</span>}
    </button>
  )
}

function ExpandableDescription({ text }) {
  const bubbleRef = useRef(null)
  const measureRef = useRef(null)
  const [canExpand, setCanExpand] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

  useLayoutEffect(() => {
    const bubble = bubbleRef.current
    const measure = measureRef.current
    if (!bubble || !measure) return undefined

    const updateOverflow = () => setCanExpand(measure.scrollHeight > measure.clientHeight + 1)
    updateOverflow()

    const observer = new ResizeObserver(updateOverflow)
    observer.observe(bubble)
    return () => observer.disconnect()
  }, [text])

  return (
    <div className="message-bubble user-description-bubble" ref={bubbleRef}>
      <div className={`user-description-content${isExpanded ? ' is-expanded' : ''}`}>{text}</div>
      {canExpand && (
        <button
          className="user-description-toggle"
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((current) => !current)}
        >
          {isExpanded ? 'Read less' : 'Read more'}
        </button>
      )}
      <div className="user-description-measure" ref={measureRef} aria-hidden="true">{text}</div>
    </div>
  )
}

function ResponseMessageMeta({ message }) {
  return (
    <div className="message-meta assistant">
      <time className="message-time" dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
      {message.requestDurationMs !== undefined && (
        <span className="message-response-time" aria-label={`Response time ${formatElapsedTime(message.requestDurationMs)}`}>
          <Icon name="clock" size={14} />
          {formatElapsedTime(message.requestDurationMs)}
        </span>
      )}
    </div>
  )
}

function MatchDetails({ details }) {
  const detailRecords = Array.isArray(details) ? details : [details]
  const detailGroups = [
    { key: 'matched', label: 'Matched', className: 'matched' },
    { key: 'not_matched', label: 'Not Matched', className: 'not-matched' },
  ].map((group) => ({
    ...group,
    items: detailRecords.flatMap((record) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) return []
      const value = record[group.key]
      const values = Array.isArray(value) ? value : [value]
      return values
        .flatMap((item) => typeof item === 'string' ? item.split(';') : item == null ? [] : [String(item)])
        .map((item) => item.trim())
        .filter(Boolean)
    }),
  })).filter((group) => group.items.length > 0)

  return (
    detailGroups.length > 0 && (
      <div className="description-match-details">
        {detailGroups.map(({ key, label, className, items }) => (
          <div
            className={`description-match-detail-group is-${className}`}
            key={key}
            role="group"
            aria-label={`${label} details, ${items.length} items`}
            title={items.length > 3 ? 'Hover or focus to see all items' : undefined}
            tabIndex={items.length > 3 ? 0 : undefined}
          >
            <h3>{label}</h3>
            <div className="description-match-detail-chips">
              {items.slice(0, 3).map((item, index) => (
                <span className="description-match-detail-chip" key={`${index}-${item}`}>
                  {item}
                </span>
              ))}
              {items.length > 3 && (
                <span className="description-match-detail-more" aria-hidden="true">...</span>
              )}
            </div>
            {items.length > 3 && (
              <div className="description-match-detail-popover">
                <h4>{label}</h4>
                <div className="description-match-detail-chips">
                  {items.map((item, index) => (
                    <span
                      className="description-match-detail-chip"
                      key={`${index}-${item}`}
                      style={{ animationDelay: `${index * 24}ms` }}
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    )
  )
}

function MatchRow({
  match,
  index,
  downloadingHash,
  onSelect,
  selectedResumes = [],
  onSelectResume,
  onDeselectResume,
  onAnimationComplete,
}) {
  const sourceHash = match.source_hash
  const hasSourceHash = sourceHash !== null
    && sourceHash !== undefined
    && String(sourceHash).trim() !== ''
  const isSelected = isResumeSelected(selectedResumes, 'sourceHash', sourceHash)
  const [isSourceTyped, setIsSourceTyped] = useState(false)
  const [isScoreTyped, setIsScoreTyped] = useState(false)
  const hasCompletedAnimationRef = useRef(false)

  const isDownloading = downloadingHash !== null
    && String(downloadingHash) === String(sourceHash)

  useEffect(() => {
    if (!isSourceTyped || !isScoreTyped || hasCompletedAnimationRef.current) return
    hasCompletedAnimationRef.current = true
    onAnimationComplete()
  }, [isScoreTyped, isSourceTyped, onAnimationComplete])

  return (
    <div className="description-match-item">
      <div
        className="description-match-card"
        data-source-hash={hasSourceHash ? String(sourceHash) : ''}
        role="group"
        aria-label={`Match ${index + 1}: ${formatCell(match.source)}`}
        style={{ '--match-score-progress': `${getScoreProgress(match.score)}%` }}
      >
        <PdfFileIcon size={17} className="pdf-file-icon--compact" />
        <span className="description-match-source" title={formatCell(match.source)}>
          <TypewriterText
            text={formatCell(match.source)}
            charactersPerTick={2}
            tickDuration={24}
            onComplete={() => setIsSourceTyped(true)}
          />
        </span>
        <span
          className="description-match-score"
          role="meter"
          aria-label="Match score"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={getScoreProgress(match.score)}
          aria-valuetext={formatScore(match.score)}
        >
          <span className="description-match-score-value">
            <TypewriterText
              text={formatScore(match.score)}
              charactersPerTick={1}
              tickDuration={55}
              onComplete={() => setIsScoreTyped(true)}
            />
          </span>
        </span>
        <button
          className="description-match-download"
          type="button"
          aria-label={`Download ${formatCell(match.source)}`}
          aria-busy={isDownloading}
          disabled={!hasSourceHash || downloadingHash !== null}
          onClick={() => onSelect(sourceHash)}
          title={hasSourceHash ? 'Download matching resume' : 'Resume hash unavailable'}
        >
          <Icon name="download" size={18} weight="bold" />
        </button>
        <button
          className={`description-match-select${isSelected ? ' is-selected' : ''}`}
          type="button"
          aria-pressed={isSelected}
          aria-label={`${isSelected ? 'Remove selected' : 'Select'} ${formatCell(match.source)}`}
          disabled={!hasSourceHash || (isSelected ? !onDeselectResume : !onSelectResume)}
          onClick={() => {
            const selection = {
              resumeName: formatCell(match.source),
              attachmentType: 'sourceHash',
              attachmentId: sourceHash,
            }
            if (isSelected) onDeselectResume?.(selection)
            else onSelectResume?.(selection)
          }}
          title={isSelected
            ? 'Remove selected resume'
            : 'Select resume'}
        >
          <Icon name={isSelected ? 'close' : 'plus'} size={18} weight="bold" />
        </button>
      </div>
      <MatchDetails details={match.details} />
    </div>
  )
}

function MatchRows({
  matches,
  downloadingHash,
  onSelect,
  selectedResumes = [],
  onSelectResume,
  onDeselectResume,
}) {
  const [visibleCount, setVisibleCount] = useState(1)

  function revealNext(index) {
    setVisibleCount((current) => Math.min(matches.length, Math.max(current, index + 2)))
  }

  return (
    <div className="description-matches">
      <h2>Matching resumes</h2>
      {matches.slice(0, visibleCount).map((match, index) => (
        <MatchRow
          key={`${match.source_hash ?? 'match'}-${index}`}
          match={match}
          index={index}
          downloadingHash={downloadingHash}
          onSelect={onSelect}
          selectedResumes={selectedResumes}
          onSelectResume={onSelectResume}
          onDeselectResume={onDeselectResume}
          onAnimationComplete={() => revealNext(index)}
        />
      ))}
    </div>
  )
}

function MatchRowsSkeleton({ message }) {
  const [stepIndex, setStepIndex] = useState(0)

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStepIndex((currentIndex) => (currentIndex + 1) % SEARCH_LOADING_STEPS.length)
    }, 4000)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <div className="description-search-loading" role="status" aria-label="Searching resumes">
      <span className="searching-indicator">
        <span className="typing-indicator chat-logo-dots" aria-hidden="true">
          <i /><i /><i />
        </span>
        <ResponseTime message={message} />
        <span className="description-loading-step" key={stepIndex}>
          {SEARCH_LOADING_STEPS[stepIndex]}
        </span>
      </span>
      <div className="description-match-skeleton-grid" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            className="description-match-skeleton-card"
            key={index}
            style={{ '--skeleton-delay': `${index * 140}ms` }}
          >
            <div className="description-match-skeleton-header">
              <span className="description-match-skeleton-avatar" />
              <span className="description-match-skeleton-file">
                <i />
                <i />
              </span>
              <span className="description-match-skeleton-download" />
            </div>
            <div className="description-match-skeleton-score">
              <span className="description-match-skeleton-progress" />
              <span className="description-match-skeleton-percent" />
            </div>
            <div className="description-match-skeleton-details">
              <span className="description-match-skeleton-label" />
              <div className="description-match-skeleton-chips">
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="description-match-skeleton-details">
              <span className="description-match-skeleton-label" />
              <div className="description-match-skeleton-chips">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function JobDescriptionPage({ selectedResumes = [], onSelectResume, onDeselectResume }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [downloadingHash, setDownloadingHash] = useState(null)
  const [downloadError, setDownloadError] = useState('')
  const conversationRef = useRef(null)
  const activeRequestRef = useRef(null)
  const isSendingRef = useRef(false)
  const isMountedRef = useRef(true)

  useEffect(() => {
    const conversation = conversationRef.current
    if (conversation) conversation.scrollTop = conversation.scrollHeight
  }, [messages])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      activeRequestRef.current?.abort()
    }
  }, [])

  async function sendDescription(value) {
    const description = value.trim()
    if (!description || isSendingRef.current) return

    isSendingRef.current = true
    const controller = new AbortController()
    activeRequestRef.current = controller
    const requestId = crypto.randomUUID()
    const requestStartedAt = performance.now()
    const createdAt = new Date().toISOString()
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', description, createdAt },
      { id: requestId, role: 'assistant', isLoading: true, createdAt, requestStartedAt },
    ])
    setIsSending(true)
    playSendSound()

    try {
      const matches = await searchResumesByDescription(description, { signal: controller.signal })
      if (!isMountedRef.current) return
      setMessages((current) => current.map((message) =>
        message.id === requestId ? { ...message, isLoading: false, matches } : message,
      ))
    } catch (error) {
      if (isMountedRef.current && error?.name !== 'AbortError') {
        setMessages((current) => current.map((message) =>
          message.id === requestId
            ? {
                ...message,
                isLoading: false,
                error: error instanceof Error ? error.message : 'Could not search resumes by job description.',
              }
            : message,
        ))
      }
    } finally {
      if (activeRequestRef.current === controller) activeRequestRef.current = null
      isSendingRef.current = false
      if (isMountedRef.current) {
        setIsSending(false)
        setMessages((current) => current.map((message) =>
          message.id === requestId
            ? {
                ...message,
                isLoading: false,
                requestDurationMs: performance.now() - requestStartedAt,
              }
            : message,
        ))
        playReceiveSound()
      }
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    const description = draft
    setDraft('')
    setVoiceError('')
    sendDescription(description)
  }

  const voice = useVoiceInput({
    onResult: ({ transcript }) => {
      if (!transcript) {
        setVoiceError('No speech was detected. Please try again.')
        return
      }
      if (isSendingRef.current) {
        setVoiceError('Wait for the current search to finish before sending your transcript.')
        return
      }
      setVoiceError('')
      sendDescription(transcript)
    },
    onError: (message) => setVoiceError(message),
  })

  async function handleMatchSelect(sourceHash) {
    if (downloadingHash !== null) return
    setDownloadError('')
    setDownloadingHash(sourceHash)
    try {
      await downloadDescriptionResume(sourceHash)
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Could not download this resume.')
    } finally {
      setDownloadingHash(null)
    }
  }

  const composer = (
    <ChatComposer
      draft={draft}
      isSending={isSending}
      onDraftChange={setDraft}
      onSubmit={handleSubmit}
      voice={voice}
      placeholder="Enter a job description..."
      ariaLabel="Job description"
      submitLabel={messages.length === 0 ? 'Submit' : undefined}
      showVoiceInput={messages.length > 0}
    />
  )

  return (
    <section className="subpage chat-page integrated-composer-page">
      <div className="chat-panel">
        <div className="conversation" ref={conversationRef}>
          <div className={`conversation-content${messages.length === 0 ? ' is-description-empty' : ''}`}>
            {messages.length === 0 ? (
              <div className="chat-empty description-search-empty">
                <span className="description-search-icon"><Icon name="pdf" size={28} /></span>
                <h2>Find the Best Resume Matches</h2>
                <p>Enter a job description below to identify candidates whose skills and experience best match your requirements.</p>
                {composer}
              </div>
            ) : messages.map((message) => (
              message.role === 'user'
                ? (
                  <div className="message-group user" key={message.id}>
                    <div className="message-row user">
                      <div className="message-stack">
                        <ExpandableDescription text={message.description} />
                        <div className="message-meta user">
                          <time className="message-time" dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                          <CopyInputButton text={message.description} />
                        </div>
                      </div>
                    </div>
                  </div>
                )
                : (
                  <div className="message-group assistant" key={message.id}>
                    <div className="message-row assistant">
                      <div className="message-stack description-message-stack">
                        {message.isLoading ? (
                          <MatchRowsSkeleton message={message} />
                        ) : message.error ? (
                          <p className="feedback-message feedback-error" role="alert">{message.error}</p>
                        ) : (
                          message.matches.length === 0
                            ? <p className="records-message">No matching resumes were found.</p>
                            : (
                              <MatchRows
                                matches={message.matches}
                                downloadingHash={downloadingHash}
                                selectedResumes={selectedResumes}
                                onSelect={handleMatchSelect}
                                onSelectResume={onSelectResume}
                                onDeselectResume={onDeselectResume}
                              />
                            )
                        )}
                        {!message.isLoading && <ResponseMessageMeta message={message} />}
                      </div>
                    </div>
                  </div>
                )
            ))}
          </div>
        </div>
        {voiceError && (
          <p className="feedback-message feedback-error chat-voice-error" role="alert">
            <Icon name="warning" size={18} /> {voiceError}
          </p>
        )}
        {downloadError && (
          <p className="feedback-message feedback-error chat-voice-error" role="alert">
            <Icon name="warning" size={18} /> {downloadError}
          </p>
        )}
        {messages.length > 0 && composer}
      </div>
    </section>
  )
}

export default JobDescriptionPage
