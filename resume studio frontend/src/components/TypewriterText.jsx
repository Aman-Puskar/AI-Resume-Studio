import { useEffect, useRef } from 'react'
import { useTypewriterText } from './useTypewriterText'

function TypewriterText({ text, charactersPerTick = 2, tickDuration = 18, onComplete }) {
  const { visibleText, visibleCount, isTyping } = useTypewriterText(text, charactersPerTick, tickDuration)
  const textRef = useRef(null)
  const hasCompletedRef = useRef(false)

  useEffect(() => {
    const conversation = textRef.current?.closest('.conversation')
    if (conversation) conversation.scrollTop = conversation.scrollHeight
  }, [visibleCount])

  useEffect(() => {
    if (isTyping || hasCompletedRef.current) return
    hasCompletedRef.current = true
    onComplete?.()
  }, [isTyping, onComplete])

  return (
    <span className="typed-response" ref={textRef}>
      {visibleText}
      {isTyping && <span className="typing-cursor" aria-hidden="true" />}
    </span>
  )
}

export default TypewriterText
