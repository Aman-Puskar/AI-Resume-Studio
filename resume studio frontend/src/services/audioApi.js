import { getAuthenticatedHeaders, throwIfUnauthorized } from './authApi'

const API_BASE_URL = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000')
const AUDIO_PATH = import.meta.env.DEV
  ? '/api/audio/generate_audio'
  : '/audio/generate_audio'

export async function generateAnswerAudio(text, { signal } = {}) {
  const response = await fetch(`${API_BASE_URL}${AUDIO_PATH}`, {
    method: 'POST',
    headers: getAuthenticatedHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ text }),
    signal,
  })

  await throwIfUnauthorized(response)

  if (!response.ok) {
    throw new Error(`Audio generation failed (${response.status}).`)
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.toLowerCase().startsWith('audio/')) {
    throw new Error('The audio service returned an invalid response.')
  }

  const audioBlob = await response.blob()
  if (audioBlob.size === 0) {
    throw new Error('The audio service returned an empty response.')
  }

  return audioBlob
}
