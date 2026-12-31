import { useCallback, useEffect, useRef, useState } from 'react'
import { sendChatMessage } from '../services/resumeApi'
import { playReceiveSound, playSendSound } from '../services/chatSounds'
import ChatComposer from './ChatComposer'
import ChatConversation from './ChatConversation'
import Icon from './Icon'
import { useVoiceInput } from './useVoiceInput'

function ChatPage({ user, selectedResumes = [], onSelectResume, onDeselectResume }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const conversationRef = useRef(null)
  const conversationContentRef = useRef(null)
  const activeRequestRef = useRef(null)
  const isSendingRef = useRef(false)
  const isMountedRef = useRef(true)
  const userName = [user?.name, user?.username, user?.email]
    .find((value) => typeof value === 'string' && value.trim())?.trim() || 'there'
  const scrollToLatest = useCallback((smooth = false) => {
    const conversation = conversationRef.current
    if (!conversation) return

    if (smooth) {
      conversation.scrollTo({ top: conversation.scrollHeight, behavior: 'smooth' })
    } else {
      conversation.scrollTop = conversation.scrollHeight
    }
  }, [])

  useEffect(() => {
    const isStreaming = messages.some((message) => message.isStreaming)
    scrollToLatest(!isStreaming)
  }, [messages, scrollToLatest])

  useEffect(() => {
    const content = conversationContentRef.current
    if (!content) return undefined

    const observer = new ResizeObserver(() => {
      if (isSendingRef.current) scrollToLatest()
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [scrollToLatest])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      activeRequestRef.current?.abort()
    }
  }, [])

  async function sendQuestion(question) {
    if (!question || isSendingRef.current) return

    isSendingRef.current = true
    const controller = new AbortController()
    activeRequestRef.current = controller
    const assistantId = crypto.randomUUID()
    const requestStartedAt = performance.now()
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', content: question, createdAt: new Date().toISOString() },
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        rawContent: '',
        isStreaming: true,
        revision: 0,
        createdAt: new Date().toISOString(),
        requestStartedAt,
      },
    ])
    setIsSending(true)
    playSendSound()

    try {
      await sendChatMessage(question, (value, options = {}) => {
        if (!isMountedRef.current) return
        setMessages((current) =>
          current.map((message) => {
            if (message.id !== assistantId) return message

            const rawContent = options.replace || typeof value !== 'string'
              ? value
              : typeof message.rawContent === 'string'
                ? message.rawContent + value
                : `${JSON.stringify(message.rawContent)}${value}`

            return {
              ...message,
              rawContent,
              content: rawContent,
              key: options.key ?? message.key,
              route: options.route ?? message.route,
              resumes: options.resumes ?? message.resumes,
              followUpQuestions: options.follow_up_questions ?? message.followUpQuestions,
              revision: options.replace ? message.revision + 1 : message.revision,
            }
          }),
        )
      }, { signal: controller.signal })
    } catch (error) {
      if (isMountedRef.current && error?.name !== 'AbortError') {
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  content: error instanceof Error ? error.message : 'Could not connect to the chat service.',
                  rawContent: error instanceof Error ? error.message : 'Could not connect to the chat service.',
                  revision: message.revision + 1,
                }
              : message,
          ),
        )
      }
    } finally {
      if (activeRequestRef.current === controller) activeRequestRef.current = null
      isSendingRef.current = false
      if (isMountedRef.current) {
        setIsSending(false)
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  isStreaming: false,
                  requestDurationMs: performance.now() - requestStartedAt,
                }
              : message,
          ),
        )
        playReceiveSound()
      }
    }
  }

  function handleSend(event) {
    event.preventDefault()
    submitQuestion(draft)
  }

  function submitQuestion(question) {
    const submittedQuestion = question.trim()
    if (!submittedQuestion || isSendingRef.current) return
    setDraft('')
    setVoiceError('')
    sendQuestion(submittedQuestion)
  }

  const voice = useVoiceInput({
    onResult: ({ transcript }) => {
      if (!transcript) {
        setVoiceError('No speech was detected. Please try again.')
        return
      }
      if (isSendingRef.current) {
        setVoiceError('Wait for the current answer to finish before sending your transcript.')
        return
      }
      setVoiceError('')
      sendQuestion(transcript)
    },
    onError: (message) => setVoiceError(message),
  })

  return (
    <section className="subpage chat-page integrated-composer-page">
      <div className="chat-panel">
        <div className="conversation" ref={conversationRef}>
          <div className="conversation-content" ref={conversationContentRef}>
            <ChatConversation
              messages={messages}
              isSending={isSending}
              onSuggestedQuestion={submitQuestion}
              selectedResumes={selectedResumes}
              userName={userName}
              onSelectResume={onSelectResume}
              onDeselectResume={onDeselectResume}
            />
          </div>
        </div>
        {voiceError && (
          <p className="feedback-message feedback-error chat-voice-error" role="alert">
            <Icon name="warning" size={18} /> {voiceError}
          </p>
        )}
        <ChatComposer
          draft={draft}
          isSending={isSending}
          onDraftChange={setDraft}
          onSubmit={handleSend}
          voice={voice}
        />
      </div>
    </section>
  )
}

export default ChatPage
