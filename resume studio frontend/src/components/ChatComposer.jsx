import { useLayoutEffect, useRef } from 'react'
import Icon from './Icon'
import { isVoiceInputSupported } from './useVoiceInput'
import { unlockChatSounds } from '../services/chatSounds'

function ChatComposer({
  draft,
  isSending,
  onDraftChange,
  onSubmit,
  voice,
  placeholder = 'Message...',
  ariaLabel = 'Message',
  submitLabel = '',
  showVoiceInput = true,
}) {
  const textareaRef = useRef(null)
  const { isRecording, interimText, start, stop } = voice
  const voiceSupported = isVoiceInputSupported()

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    textarea.style.height = 'auto'
    textarea.style.height = `${textarea.scrollHeight}px`
  }, [draft])

  function handleMicClick() {
    unlockChatSounds()
    if (isRecording) stop()
    else start()
  }

  return (
    <form
      className={`chat-composer${isRecording ? ' is-recording' : ''}${submitLabel ? ' is-initial' : ''}`}
      onSubmit={onSubmit}
    >
      <div className="composer-row">
        {isRecording
          ? (
            <div className="voice-recording-input" role="status" aria-live="polite">
              <span className="voice-waveform" aria-hidden="true">
                {Array.from({ length: 27 }, (_, index) => (
                  <i key={index} style={{ animationDelay: `${-((index % 9) * 0.08)}s` }} />
                ))}
              </span>
              <span className="voice-recording-text">{interimText || 'Listening...'}</span>
            </div>
          )
          : (
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              rows={1}
              placeholder={placeholder}
              aria-label={ariaLabel}
            />
          )}
        {showVoiceInput && (
          <button
            className={`mic-button${isRecording ? ' is-recording' : ''}`}
            type="button"
            onClick={handleMicClick}
            disabled={!voiceSupported || isSending}
            aria-label={isRecording ? 'Stop recording and send transcript' : 'Record a voice message'}
            title={voiceSupported ? (isRecording ? 'Stop and send transcript' : 'Record a voice message') : 'Voice input is not supported in this browser'}
          >
            <Icon name={isRecording ? 'stop' : 'mic'} size={20} />
          </button>
        )}
        <button
          className={`send-button${submitLabel ? ' has-submit-label' : ''}`}
          type="submit"
          disabled={!draft.trim() || isSending || isRecording}
          aria-label={submitLabel || 'Send message'}
        >
          <Icon name="send" size={18} />
          {submitLabel && <span>{submitLabel}</span>}
        </button>
      </div>
    </form>
  )
}

export default ChatComposer
