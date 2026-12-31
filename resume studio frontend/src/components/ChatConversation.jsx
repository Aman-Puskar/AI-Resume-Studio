import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import PdfFileIcon from './PdfFileIcon'
import BackendResult from './BackendResult'
import TypewriterMarkdown from './TypewriterMarkdown'
import TypewriterText from './TypewriterText'
import { generateAnswerAudio } from '../services/audioApi'
import { downloadDescriptionResume } from '../services/resumeApi'
import { isResumeSelected } from '../resumeSelection'

const PREBUILT_QUESTIONS = [
  'How many resumes are uploaded today',
  'Find candidates with Python and Java skills.',
  'How many resumes are uploaded in the database?',
  'Show candidates with more than 2 years of experience.',
  'Find candidates with AI-based projects.',
  'What is the average work experience of candidates?',
  'Which candidates have the strongest sales development experience?',
  'Which candidates have experience in business development?',
]

function getAnswerMessageText(message) {
  if (typeof message === 'string') return message

  if (message && typeof message === 'object' && !Array.isArray(message)) {
    for (const key of ['content', 'message', 'text']) {
      if (typeof message[key] === 'string') return message[key]
    }
  }

  if (message === null || message === undefined) return ''
  return typeof message === 'object' ? JSON.stringify(message, null, 2) : String(message)
}

function parseAnswerTextBlocks(content) {
  if (typeof content !== 'string') return null
  const start = content.search(/\S/)
  if (start < 0 || content[start] !== '[') return null

  let depth = 0
  let inString = false
  let isEscaped = false
  for (let index = start; index < content.length; index += 1) {
    const character = content[index]

    if (inString) {
      if (isEscaped) isEscaped = false
      else if (character === '\\') isEscaped = true
      else if (character === '"') inString = false
      continue
    }

    if (character === '"') inString = true
    else if (character === '[' || character === '{') depth += 1
    else if (character === ']' || character === '}') {
      depth -= 1
      if (depth === 0) {
        try {
          const parsed = JSON.parse(content.slice(start, index + 1))
          if (
            !Array.isArray(parsed)
            || parsed.length === 0
            || !parsed.every((item) => (
              typeof item === 'string'
              || (item && typeof item === 'object' && !Array.isArray(item) && typeof item.text === 'string')
            ))
          ) return null

          const trailingText = content.slice(index + 1).trim()
          return trailingText ? [...parsed, trailingText] : parsed
        } catch {
          return null
        }
      }
    }
  }

  return null
}

function getAnswerMessages(content, parseTextBlocks = true) {
  if (Array.isArray(content)) {
    return content.flatMap((item) => {
      if (typeof item === 'string') {
        return (parseTextBlocks ? parseAnswerTextBlocks(item) : null) ?? [item]
      }

      if (Array.isArray(item)) return getAnswerMessages(item, parseTextBlocks) ?? [item]
      if (item && typeof item === 'object' && typeof item.text === 'string') {
        return (parseTextBlocks ? parseAnswerTextBlocks(item.text) : null) ?? [item]
      }
      return [item]
    })
  }

  return parseTextBlocks ? parseAnswerTextBlocks(content) : null
}

function getMessageContentText(content) {
  const messages = getAnswerMessages(content)
  return messages
    ? messages.map(getAnswerMessageText).join('\n\n')
    : getAnswerMessageText(content)
}

function formatLabeledAnswer(text) {
  const sections = text.split(/\s*•\s*/).map((section) => section.trim()).filter(Boolean)
  const labeledSections = sections.map((section) => {
    const separatorIndex = section.indexOf(':')
    if (separatorIndex < 1 || separatorIndex > 60) return null

    return {
      label: section.slice(0, separatorIndex).trim(),
      details: section.slice(separatorIndex + 1).trim(),
    }
  })

  if (labeledSections.length < 2 || labeledSections.some((section) => !section)) return text

  return labeledSections.map(({ label, details }) => {
    const points = details.split(/\s*;\s*/).filter(Boolean)
    return `### ${label}\n\n${points.map((point) => `- ${point}`).join('\n')}`
  }).join('\n\n')
}

function getResumeSources(resumes) {
  const entries = Array.isArray(resumes)
    ? resumes
    : resumes && typeof resumes === 'object'
      ? [resumes]
      : []

  return entries.flatMap((resume) => {
    if (!resume || typeof resume !== 'object' || Array.isArray(resume)) return []

    const resumeFileName = typeof resume.resume_file_name === 'string'
      ? resume.resume_file_name.trim()
      : ''
    if (resumeFileName) {
      return [{
        resumeFileName,
        sourceHash: typeof resume.source_hash === 'string' ? resume.source_hash.trim() : '',
      }]
    }

    if ('resume_file_name' in resume || 'source_hash' in resume) return []

    return Object.entries(resume).flatMap(([sourceHash, fileName]) => {
      if (typeof fileName !== 'string' || !fileName.trim()) return []
      return [{ resumeFileName: fileName.trim(), sourceHash: sourceHash.trim() }]
    })
  })
}

function getCopyableMessageText(message) {
  const content = getMessageContentText(message.content)
  const route = message.route === undefined || message.route === null
    ? ''
    : String(message.route).trim()
  const resumeNames = getResumeSources(message.resumes).map(({ resumeFileName }) => resumeFileName)

  return [
    content.trim(),
    route ? `Source: ${route}` : '',
    resumeNames.length ? resumeNames.join(', ') : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}

function getSpeakableMessageText(message) {
  const content = getMessageContentText(message.content)

  return content
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(```[\s\S]*?```|`)([\s\S]*?)\1/g, '$2')
    .replace(/[*_~#>|]/g, '')
    .trim()
}

function AnswerMessages({ messages, onComplete }) {
  const [visibleCount, setVisibleCount] = useState(1)

  return messages.slice(0, visibleCount).map((message, index) => (
    <TypewriterMarkdown
      key={index}
      text={formatLabeledAnswer(getAnswerMessageText(message))}
      onComplete={index === messages.length - 1
        ? onComplete
        : () => setVisibleCount(index + 2)}
    />
  ))
}

function FollowUpQuestions({ questions, isSending, onSuggestedQuestion }) {
  const [visibleCount, setVisibleCount] = useState(1)
  const [completedCount, setCompletedCount] = useState(0)

  return (
    <>
      <p className="chat-follow-up-label"><strong>Explore Further</strong></p>
      <div className="chat-follow-up-list">
        {questions.slice(0, visibleCount).map((question, index) => (
          <button
            className="chat-follow-up-button"
            type="button"
            key={`${question}-${index}`}
            aria-label={question.trim()}
            onClick={() => onSuggestedQuestion(question.trim())}
            disabled={isSending || index >= completedCount}
          >
            <Icon name="arrowBendDownRight" size={18} />
            <TypewriterText
              text={question.trim()}
              charactersPerTick={4}
              tickDuration={12}
              onComplete={() => {
                setCompletedCount((current) => Math.max(current, index + 1))
                setVisibleCount((current) => Math.min(questions.length, Math.max(current, index + 2)))
              }}
            />
          </button>
        ))}
      </div>
    </>
  )
}

function formatTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatElapsedTime(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`

  const minutes = Math.floor(seconds / 60)
  return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`
}

function ResponseTime({ message }) {
  const [now, setNow] = useState(() => performance.now())

  useEffect(() => {
    if (!message.isStreaming) return undefined

    const interval = window.setInterval(() => setNow(performance.now()), 100)
    return () => window.clearInterval(interval)
  }, [message.isStreaming])

  if (message.requestDurationMs === undefined && message.requestStartedAt === undefined) return null

  const elapsed = message.requestDurationMs
    ?? now - message.requestStartedAt
  const text = formatElapsedTime(elapsed)

  return (
    <span className="response-time" aria-label={`Backend response time ${text}`}>
      {text}
    </span>
  )
}

function ResumeSources({
  sources,
  messageId,
  selectedResumes = [],
  onSelectResume,
  onDeselectResume,
}) {
  const detailsId = `resume-source-details-${messageId}`
  const [downloadingHash, setDownloadingHash] = useState('')
  const [downloadError, setDownloadError] = useState('')
  if (sources.length === 0) return null

  async function downloadSource(sourceHash) {
    if (!sourceHash || downloadingHash) return
    setDownloadingHash(sourceHash)
    setDownloadError('')
    try {
      await downloadDescriptionResume(sourceHash)
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Could not download resume.')
    } finally {
      setDownloadingHash('')
    }
  }

  return (
    <div className="chat-resume-sources" role="group" aria-label="Resume sources">
      <div className="chat-resume-source">
        <div
          className="chat-resume-source-trigger"
          role="group"
          tabIndex={0}
          aria-label={`Show details for ${sources.length} matching ${sources.length === 1 ? 'resume' : 'resumes'}`}
          aria-describedby={detailsId}
          aria-controls={detailsId}
          aria-haspopup="dialog"
        >
          <span className="chat-resume-source-icons" aria-hidden="true">
            {sources.slice(0, 3).map(({ resumeFileName, sourceHash }, index) => (
              <span
                className="chat-resume-source-icon"
                key={`${sourceHash || resumeFileName}-${index}`}
              >
                <Icon name="pdf" size={13} />
              </span>
            ))}
            {sources.length > 3 && <span className="chat-resume-source-more">…</span>}
          </span>
          <span>{sources.length} {sources.length === 1 ? 'resume' : 'resumes'}</span>
        </div>
        <div
          className="chat-resume-source-popover"
          id={detailsId}
          role="dialog"
          aria-label="Matching resumes"
        >
          <ul className="chat-resume-source-list">
            {sources.map(({ resumeFileName, sourceHash }, index) => {
              const isSelected = isResumeSelected(selectedResumes, 'sourceHash', sourceHash)

              return (
                <li
                  className="chat-resume-source-item"
                  key={`${sourceHash || resumeFileName}-${index}`}
                  data-source-hash={sourceHash || undefined}
                >
                  <div className="chat-resume-source-row">
                    <PdfFileIcon size={20} className="pdf-file-icon--chat" />
                    <span className="chat-resume-source-file-name">{resumeFileName}</span>
                    <span className="chat-resume-source-actions">
                      <button
                        className="chat-resume-source-action chat-resume-source-download"
                        type="button"
                        disabled={!sourceHash || Boolean(downloadingHash)}
                        aria-busy={Boolean(sourceHash && downloadingHash === sourceHash)}
                        onClick={() => downloadSource(sourceHash)}
                        title={sourceHash ? `Download ${resumeFileName}` : 'Source hash unavailable'}
                        aria-label={`Download ${resumeFileName}`}
                      >
                        {sourceHash && downloadingHash === sourceHash
                          ? <span className="spinner" />
                          : <Icon name="download" size={17} />}
                      </button>
                      <button
                        className={`chat-resume-source-action chat-resume-source-select${isSelected ? ' is-selected' : ''}`}
                        type="button"
                        disabled={!sourceHash || (isSelected ? !onDeselectResume : !onSelectResume)}
                        aria-pressed={isSelected}
                        onClick={() => {
                          const selection = {
                            resumeName: resumeFileName,
                            attachmentType: 'sourceHash',
                            attachmentId: sourceHash,
                          }
                          if (isSelected) onDeselectResume?.(selection)
                          else onSelectResume?.(selection)
                        }}
                        title={isSelected
                          ? 'Remove selected resume'
                          : 'Select resume'}
                        aria-label={`${isSelected ? 'Remove selected' : 'Select'} ${resumeFileName}`}
                      >
                        <Icon name={isSelected ? 'close' : 'plus'} size={17} />
                      </button>
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
          {downloadError && <p className="chat-resume-source-error" role="alert">{downloadError}</p>}
        </div>
      </div>
    </div>
  )
}

function ConversationMessage({
  message,
  isSending,
  onSuggestedQuestion,
  selectedResumes = [],
  onSelectResume,
  onDeselectResume,
}) {
  const [completedAnswerVersion, setCompletedAnswerVersion] = useState(null)
  const [copyStatus, setCopyStatus] = useState('')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isSpeechLoading, setIsSpeechLoading] = useState(false)
  const [speechError, setSpeechError] = useState('')
  const speechRequestRef = useRef(null)
  const audioRef = useRef(null)
  const audioUrlRef = useRef(null)
  const answerVersion = `${message.id}-${message.revision}`
  const isAnswer = message.key === 'answer' || message.key === 'answers'
  const hasAnimatedAnswer = message.role === 'assistant'
    && isAnswer
    && (typeof message.content === 'string' || Array.isArray(message.content))
  const answerMessages = message.role === 'assistant' && isAnswer
    ? getAnswerMessages(message.content, !message.isStreaming)
    : null
  const hasAnswerMessages = Array.isArray(answerMessages)
  const followUpQuestions = Array.isArray(message.followUpQuestions)
    ? message.followUpQuestions.filter((question) => typeof question === 'string' && question.trim())
    : []
  const resumeSources = getResumeSources(message.resumes)
  const sourceRoute = message.route === undefined || message.route === null
    ? ''
    : String(message.route).trim()
  const isAnswerComplete = !message.isStreaming
    && (!hasAnimatedAnswer || completedAnswerVersion === answerVersion)
  const isSearching = message.role === 'assistant' && message.isStreaming && !message.content
  const copyableMessageText = getCopyableMessageText(message)
  const canCopyMessage = copyableMessageText.trim() !== ''
    && (message.role === 'user' || isAnswerComplete)
  const speakableMessageText = getSpeakableMessageText(message)
  const canSpeakMessage = message.role === 'assistant'
    && isAnswerComplete
    && speakableMessageText !== ''

  useEffect(() => {
    if (!copyStatus) return undefined

    const timeout = window.setTimeout(() => setCopyStatus(''), 1800)
    return () => window.clearTimeout(timeout)
  }, [copyStatus])

  useEffect(() => () => {
    speechRequestRef.current?.abort()
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
    }
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
  }, [])

  function stopSpeech() {
    speechRequestRef.current?.abort()
    speechRequestRef.current = null
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.src = ''
      audioRef.current = null
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
    setIsSpeechLoading(false)
    setIsSpeaking(false)
  }

  async function copyMessage() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.')
      await navigator.clipboard.writeText(copyableMessageText)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  async function speakMessage() {
    if (!canSpeakMessage) return
    if (isSpeaking) {
      stopSpeech()
      return
    }

    stopSpeech()
    setSpeechError('')
    setIsSpeechLoading(true)
    setIsSpeaking(true)
    const controller = new AbortController()
    speechRequestRef.current = controller

    try {
      const audioBlob = await generateAnswerAudio(speakableMessageText, { signal: controller.signal })
      if (speechRequestRef.current !== controller) return

      const audioUrl = URL.createObjectURL(audioBlob)
      audioUrlRef.current = audioUrl
      const audio = new Audio(audioUrl)
      audio.playbackRate = 1
      audio.preservesPitch = true
      audioRef.current = audio
      audio.onended = stopSpeech
      audio.onerror = () => {
        stopSpeech()
        setSpeechError('Audio playback failed.')
      }
      await audio.play()
      if (speechRequestRef.current === controller) {
        speechRequestRef.current = null
        setIsSpeechLoading(false)
      }
    } catch (error) {
      if (error?.name === 'AbortError' || speechRequestRef.current !== controller) return
      stopSpeech()
      setSpeechError(error instanceof Error ? error.message : 'Audio playback failed.')
    }
  }

  return (
    <div className={`message-group ${message.role}`}>
      <div className={`message-row ${message.role}${isSearching ? ' is-searching' : ''}`}>
        <div className="message-stack">
          <div className={`message-bubble${isSearching ? ' message-bubble-searching' : ''}`}>
            {hasAnswerMessages
              ? (
                <>
                  <h3 className="chat-answer-title">Answer</h3>
                  <AnswerMessages
                    key={answerVersion}
                    messages={answerMessages}
                    onComplete={() => setCompletedAnswerVersion(answerVersion)}
                  />
                </>
              )
              : message.role === 'assistant' && typeof message.content === 'object' && message.content
                ? <BackendResult
                    value={message.content}
                    label={message.key}
                    animate
                    key={`${message.id}-${message.revision}`}
                  />
                : message.role === 'assistant'
                  && typeof message.content === 'string'
                  && (message.content || hasAnimatedAnswer)
                  ? (
                    <>
                      {isAnswer && <h3 className="chat-answer-title">Answer</h3>}
                      <TypewriterMarkdown
                        key={answerVersion}
                        text={isAnswer && !message.isStreaming
                          ? formatLabeledAnswer(message.content)
                          : message.content}
                        onComplete={hasAnimatedAnswer ? () => setCompletedAnswerVersion(answerVersion) : undefined}
                      />
                    </>
                  )
                  : message.content || (message.isStreaming
                    ? (
                      <span className="searching-indicator" role="status" aria-label="Searching" aria-live="polite">
                        <span className="typing-indicator chat-logo-dots" aria-hidden="true">
                          <i /><i /><i />
                        </span>
                        <ResponseTime message={message} />
                      </span>
                    )
                    : '')}
            {message.role === 'assistant' && message.isStreaming && message.content && (
              <span className="typing-indicator streaming-indicator chat-logo-dots" aria-label="Generating response">
                <i /><i /><i />
                <ResponseTime message={message} />
              </span>
            )}
            {message.role === 'assistant'
            && isAnswerComplete
            && (sourceRoute || resumeSources.length > 0)
            && (
              <div className="chat-source-row">
                {sourceRoute && (
                  <p className="chat-route">
                    <strong>Source:</strong>
                    <span>
                      <TypewriterText text={sourceRoute} charactersPerTick={4} tickDuration={12} />
                    </span>
                  </p>
                )}
                <ResumeSources
                  sources={resumeSources}
                  messageId={message.id}
                  selectedResumes={selectedResumes}
                  onSelectResume={onSelectResume}
                  onDeselectResume={onDeselectResume}
                />
              </div>
            )}
          </div>
          {(message.role === 'user' || isAnswerComplete) && (
            <div className={`message-meta ${message.role}`}>
              <time className="message-time" dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
              {message.role === 'assistant' && message.requestDurationMs !== undefined && (
                <span className="message-response-time" aria-label={`Response time ${formatElapsedTime(message.requestDurationMs)}`}>
                  <Icon name="clock" size={14} />
                  {formatElapsedTime(message.requestDurationMs)}
                </span>
              )}
              {canSpeakMessage && (
                <button
                  className={`message-copy-button${isSpeaking ? ' is-speaking' : ''}`}
                  type="button"
                  onClick={speakMessage}
                  aria-label={speechError || (isSpeaking ? 'Stop reading response' : 'Read response aloud')}
                  aria-busy={isSpeechLoading}
                  title={speechError || (isSpeechLoading ? 'Generating audio…' : (isSpeaking ? 'Stop reading' : 'Read response aloud'))}
                >
                  <Icon name={isSpeaking ? 'pause' : 'speaker'} size={16} />
                </button>
              )}
              {speechError && <span className="speech-error" role="status">{speechError}</span>}
              {canCopyMessage && (
                <button
                  className={`message-copy-button${copyStatus ? ` is-${copyStatus}` : ''}`}
                  type="button"
                  onClick={copyMessage}
                  aria-label={copyStatus === 'copied' ? 'Copied message' : copyStatus === 'failed' ? 'Copy failed' : 'Copy message'}
                  title={copyStatus === 'copied' ? 'Copied' : copyStatus === 'failed' ? 'Copy failed' : 'Copy message'}
                >
                  <Icon name={copyStatus === 'copied' ? 'check' : 'copy'} size={15} />
                  {copyStatus && <span role="status">{copyStatus === 'copied' ? 'Copied' : 'Copy failed'}</span>}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {message.role === 'assistant' && followUpQuestions.length > 0 && isAnswerComplete && (
        <div className="chat-follow-up-questions">
          <FollowUpQuestions
            questions={followUpQuestions}
            isSending={isSending}
            onSuggestedQuestion={onSuggestedQuestion}
          />
        </div>
      )}
    </div>
  )
}

function ChatConversation({
  messages,
  isSending,
  onSuggestedQuestion,
  onSelectResume,
  onDeselectResume,
  selectedResumes = [],
  userName,
}) {
  if (messages.length === 0) {
    return (
      <div className="chat-empty" aria-label="Suggested questions">
        <h2 className="chat-suggestions-heading">
          Hello <span className="chat-greeting-name">{userName}</span>, here are some things you can ask.
        </h2>
        <div className="chat-suggestions">
          {PREBUILT_QUESTIONS.map((question) => (
            <button
              className="chat-suggestion"
              type="button"
              key={question}
              onClick={() => onSuggestedQuestion(question)}
              disabled={isSending}
            >
              <Icon name="search" size={18} />
              <span>{question}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  return messages.map((message) => (
    <ConversationMessage
      key={message.id}
      message={message}
      isSending={isSending}
      onSuggestedQuestion={onSuggestedQuestion}
      selectedResumes={selectedResumes}
      onSelectResume={onSelectResume}
      onDeselectResume={onDeselectResume}
    />
  ))
}

export default ChatConversation
