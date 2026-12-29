import { useCallback, useEffect, useRef, useState } from 'react'

const SpeechRecognitionClass = typeof window !== 'undefined'
  ? window.SpeechRecognition || window.webkitSpeechRecognition
  : null

export function isVoiceInputSupported() {
  return Boolean(SpeechRecognitionClass)
}

export function useVoiceInput({ onResult, onError }) {
  const [isRecording, setIsRecording] = useState(false)
  const [interimText, setInterimText] = useState('')
  const sessionRef = useRef(null)
  const callbacksRef = useRef({ onResult, onError })

  useEffect(() => {
    callbacksRef.current = { onResult, onError }
  }, [onResult, onError])

  useEffect(() => () => {
    const session = sessionRef.current
    if (!session) return
    session.cancelled = true
    window.clearTimeout(session.silenceTimer)
    session.recognition.abort()
  }, [])

  const stop = useCallback(() => {
    const session = sessionRef.current
    if (!session) return
    window.clearTimeout(session.silenceTimer)
    session.recognition.stop()
  }, [])

  const start = useCallback(() => {
    if (sessionRef.current) return
    if (!isVoiceInputSupported()) {
      callbacksRef.current.onError?.('Voice input is not supported in this browser.')
      return
    }

    const recognition = new SpeechRecognitionClass()
    const session = { recognition, cancelled: false, silenceTimer: null }
    let transcript = ''
    let interimTranscript = ''
    let failure = ''

    function finish() {
      if (sessionRef.current !== session) return
      window.clearTimeout(session.silenceTimer)
      sessionRef.current = null
      setIsRecording(false)
      setInterimText('')
      if (session.cancelled) return
      if (failure) {
        callbacksRef.current.onError?.(failure)
        return
      }

      callbacksRef.current.onResult?.({
        transcript: [transcript, interimTranscript].filter(Boolean).join(' ').trim(),
      })
    }

    recognition.lang = navigator.language || 'en-US'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onresult = (event) => {
      const finalSegments = []
      let interim = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        if (result.isFinal) finalSegments.push(result[0].transcript)
        else interim += result[0].transcript
      }
      if (finalSegments.length) transcript = [transcript, ...finalSegments].filter(Boolean).join(' ')
      interimTranscript = interim.trim()
      setInterimText([transcript, interimTranscript].filter(Boolean).join(' '))

      if (finalSegments.length || interimTranscript) {
        window.clearTimeout(session.silenceTimer)
        session.silenceTimer = window.setTimeout(() => {
          if (sessionRef.current === session) recognition.stop()
        }, 1200)
      }
    }
    recognition.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return
      failure = event.error === 'not-allowed'
        ? 'Speech recognition permission was denied.'
        : 'Voice recognition failed. Please try again.'
    }
    recognition.onend = finish

    sessionRef.current = session
    try {
      recognition.start()
      setIsRecording(true)
    } catch {
      sessionRef.current = null
      setIsRecording(false)
      callbacksRef.current.onError?.('Could not start voice recording. Please try again.')
    }
  }, [])

  return { isRecording, interimText, start, stop }
}
