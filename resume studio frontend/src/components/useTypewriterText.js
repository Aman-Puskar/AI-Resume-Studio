import { useEffect, useState } from 'react'

export function useTypewriterText(text, charactersPerTick = 2, tickDuration = 18) {
  const [visibleCount, setVisibleCount] = useState(0)
  const characters = Array.from(text)

  useEffect(() => {
    if (visibleCount >= characters.length) return undefined

    const timer = window.setTimeout(
      () => setVisibleCount((current) => Math.min(current + charactersPerTick, characters.length)),
      tickDuration,
    )
    return () => window.clearTimeout(timer)
  }, [characters.length, charactersPerTick, tickDuration, visibleCount])

  return {
    visibleText: characters.slice(0, visibleCount).join(''),
    visibleCount,
    isTyping: visibleCount < characters.length,
  }
}
