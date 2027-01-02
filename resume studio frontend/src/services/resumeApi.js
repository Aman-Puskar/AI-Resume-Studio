import { getAuthenticatedHeaders, throwIfUnauthorized } from './authApi'

const API_BASE_URL = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000')
let uploadedResumesRequest = null
const SEARCH_COUNT_ENDPOINTS = {
  resume: '/user/search_resume_count',
  jobDescription: '/user/jd_search_count',
}

async function apiFetch(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: getAuthenticatedHeaders(options.headers),
  })
  await throwIfUnauthorized(response)
  return response
}

async function saveSearchCount(searchType) {
  const endpoint = SEARCH_COUNT_ENDPOINTS[searchType]
  if (!endpoint) throw new Error(`Unknown search type: ${searchType}`)

  const path = import.meta.env.DEV ? `/api${endpoint}` : endpoint
  const response = await apiFetch(`${API_BASE_URL}${path}`, { method: 'POST' })
  if (!response.ok) {
    const body = (await response.text()).trim()
    let detail = body
    try {
      const payload = JSON.parse(body)
      detail = payload?.detail ?? payload?.message ?? payload?.error ?? detail
    } catch {
      // The response body may be plain text.
    }
    throw new Error(
      typeof detail === 'string' && detail
        ? `The search completed, but its count could not be saved: ${detail}`
        : `The search completed, but its count could not be saved (${response.status}).`,
    )
  }
}

function getPayloadValue(payload, payloadKeys, metadataKeys = []) {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    for (const key of payloadKeys) {
      if (key in payload) {
        return {
          value: payload[key],
          key,
          metadata: Object.fromEntries(metadataKeys
            .filter((metadataKey) => metadataKey in payload)
            .map((metadataKey) => [metadataKey, payload[metadataKey]])),
        }
      }
    }
  }
  return { value: payload, key: null, metadata: {} }
}

function parsePayload(data, payloadKeys, metadataKeys) {
  try {
    return getPayloadValue(JSON.parse(data), payloadKeys, metadataKeys)
  } catch {
    return { value: data, key: null, metadata: {} }
  }
}

function emitEventData(data, onText, payloadKeys, metadataKeys) {
  if (!data || data === '[DONE]') return
  const { value, key, metadata } = parsePayload(data, payloadKeys, metadataKeys)
  onText(value, { replace: typeof value !== 'string', key, ...metadata })
}

async function readResponseStream(response, onText, responseOptions = {}) {
  const contentType = response.headers.get('content-type') || ''
  const isEventStream = contentType.includes('text/event-stream')
  const isJson = contentType.includes('application/json')
  const bufferAsJson = isJson || (responseOptions.parsePlainJson && !contentType)
  const payloadKeys = responseOptions.payloadKeys ?? ['pipeline_result', 'message', 'response', 'detail']
  const metadataKeys = responseOptions.metadataKeys ?? []

  if (!response.body) {
    const text = await response.text()
    if (isJson || responseOptions.parsePlainJson) {
      const { value, key, metadata } = parsePayload(text, payloadKeys, metadataKeys)
      onText(value, { replace: true, key, ...metadata })
    } else {
      onText(text)
    }
    return text
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let result = ''
  let pending = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      result += chunk

      if (isEventStream) {
        pending += chunk
        const lines = pending.split(/\r?\n/)
        pending = lines.pop() ?? ''
        for (const line of lines) {
          if (line.startsWith('data:')) {
            emitEventData(line.slice(5).trimStart(), onText, payloadKeys, metadataKeys)
          }
        }
      } else if (!bufferAsJson) {
        onText(chunk)
      }
    }
  } finally {
    reader.releaseLock()
  }

  const remaining = decoder.decode()
  result += remaining
  if (isEventStream && pending.startsWith('data:')) {
    emitEventData(pending.slice(5).trimStart(), onText, payloadKeys, metadataKeys)
  } else if (bufferAsJson) {
    const { value, key, metadata } = parsePayload(result, payloadKeys, metadataKeys)
    onText(value, { replace: true, key, ...metadata })
  } else if (!contentType && !isEventStream) {
    try {
      const { value, key, metadata } = getPayloadValue(JSON.parse(result), payloadKeys, metadataKeys)
      onText(value, { replace: true, key, ...metadata })
    } catch {
      if (remaining) onText(remaining)
    }
  } else if (remaining) {
    onText(remaining)
  }

  return result
}

async function post(path, options, onText, responseOptions) {
  const response = await apiFetch(`${API_BASE_URL}${path}`, options)
  const text = await readResponseStream(response, onText, responseOptions)
  return { response, text }
}

export function uploadResume(file, onText, options = {}) {
  const formData = new FormData()
  formData.append('file', file)

  const uploadPath = import.meta.env.DEV ? '/api/upload' : '/upload'
  return post(uploadPath, { method: 'POST', body: formData, signal: options.signal }, onText)
}

export function getUploadedResumes() {
  if (uploadedResumesRequest) return uploadedResumesRequest

  const request = (async () => {
    const recordsPath = import.meta.env.DEV ? '/api/allrecords' : '/allrecords'
    const response = await apiFetch(`${API_BASE_URL}${recordsPath}`)
    if (!response.ok) {
      throw new Error(`Could not load uploaded resumes (${response.status}).`)
    }

    const resumes = await response.json()
    if (!Array.isArray(resumes) || resumes.some((resume) =>
      !resume || typeof resume !== 'object' || Array.isArray(resume),
    )) {
      throw new Error('The resume service returned an invalid list of records.')
    }

    return resumes
  })()
  const sharedRequest = request.finally(() => {
    if (uploadedResumesRequest === sharedRequest) uploadedResumesRequest = null
  })
  uploadedResumesRequest = sharedRequest
  return sharedRequest
}

export async function saveResumeSelection({ candidate_name, job_title, resume_name, source_hash }) {
  const values = { candidate_name, job_title, resume_name, source_hash }
  if (Object.values(values).some((value) => typeof value !== 'string' || !value.trim())) {
    throw new Error('Candidate name, job title, resume name, and source hash are required.')
  }

  const headers = getAuthenticatedHeaders({ 'Content-Type': 'application/json' })
  if (!headers.Authorization) throw new Error('You must be signed in to select a resume.')

  const savePath = import.meta.env.DEV ? '/api/user/save_resume' : '/user/save_resume'
  const response = await apiFetch(`${API_BASE_URL}${savePath}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(values),
  })
  const responseText = await response.text()
  if (!response.ok) {
    let message = responseText.trim() || `Could not save this resume (${response.status}).`
    try {
      const payload = JSON.parse(responseText)
      const detail = payload && typeof payload === 'object'
        ? payload.detail ?? payload.message ?? payload.error
        : payload
      if (typeof detail === 'string' && detail.trim()) message = detail.trim()
      if (Array.isArray(detail)) {
        const messages = detail
          .map((item) => item && typeof item === 'object' ? item.msg : '')
          .filter((item) => typeof item === 'string' && item.trim())
        if (messages.length) message = messages.join(' ')
      }
    } catch {
      // The response body may be plain text.
    }
    throw new Error(message)
  }
}

export async function getSavedResumeSelections() {
  const path = '/user/list_selected_resume'
  const requestPath = import.meta.env.DEV ? `/api${path}` : path
  const response = await apiFetch(`${API_BASE_URL}${requestPath}`, { method: 'GET' })
  if (!response.ok) {
    const responseText = await response.text()
    let message = responseText.trim() || `Could not load saved resumes (${response.status}).`
    try {
      const payload = JSON.parse(responseText)
      const detail = payload && typeof payload === 'object'
        ? payload.detail ?? payload.message ?? payload.error
        : payload
      if (typeof detail === 'string' && detail.trim()) message = detail.trim()
    } catch {
      // The response body may be plain text.
    }
    throw new Error(message)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('The saved resumes service returned an invalid response.')
  }
  if (!Array.isArray(payload) || payload.some(
    (resume) => !resume || typeof resume !== 'object' || Array.isArray(resume),
  )) {
    throw new Error('The saved resumes service returned an invalid list.')
  }

  return payload
}

export async function getCandidateProfileSummary(sourceHash, options = {}) {
  const normalizedSourceHash = typeof sourceHash === 'string' ? sourceHash.trim() : ''
  if (!normalizedSourceHash) {
    throw new Error('A source hash is required to load the candidate profile summary.')
  }

  const path = `/user/candidate/profile-summary/${encodeURIComponent(normalizedSourceHash)}`
  const requestPath = import.meta.env.DEV ? `/api${path}` : path
  const response = await apiFetch(`${API_BASE_URL}${requestPath}`, { signal: options.signal })
  if (!response.ok) {
    const responseText = (await response.text()).trim()
    let message = responseText || `Could not load the candidate profile summary (${response.status}).`
    try {
      const payload = JSON.parse(responseText)
      const detail = payload && typeof payload === 'object'
        ? payload.detail ?? payload.message ?? payload.error
        : payload
      if (typeof detail === 'string' && detail.trim()) message = detail.trim()
    } catch {
      // The response body may be plain text.
    }
    throw new Error(message)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('The candidate profile summary service returned an invalid response.')
  }
  if (
    !payload
    || typeof payload !== 'object'
    || typeof payload.profile_summary !== 'string'
    || !Array.isArray(payload.skills)
    || payload.skills.some((skill) => typeof skill !== 'string')
    || !Array.isArray(payload.experience)
    || payload.experience.some((experience) =>
      !experience
      || typeof experience !== 'object'
      || Array.isArray(experience)
      || ['company', 'job_title', 'start_date', 'end_date'].some((field) =>
        !(field in experience)
        || (experience[field] !== null && typeof experience[field] !== 'string'),
      ),
    )
  ) {
    throw new Error('The candidate profile summary service returned an invalid response.')
  }

  return {
    profileSummary: payload.profile_summary,
    skills: payload.skills.map((skill) => skill.trim()).filter(Boolean),
    experience: payload.experience,
  }
}

export async function deleteSavedResumeSelection(sourceHash) {
  const normalizedSourceHash = typeof sourceHash === 'string' ? sourceHash.trim() : ''
  if (!normalizedSourceHash) {
    throw new Error('A source hash is required to remove a saved resume.')
  }

  const path = `/user/delete_selected_resume/${encodeURIComponent(normalizedSourceHash)}`
  const requestPath = import.meta.env.DEV ? `/api${path}` : path
  const response = await apiFetch(`${API_BASE_URL}${requestPath}`, { method: 'DELETE' })
  if (!response.ok) {
    const responseText = await response.text()
    let message = responseText.trim() || `Could not remove this saved resume (${response.status}).`
    try {
      const payload = JSON.parse(responseText)
      const detail = payload && typeof payload === 'object'
        ? payload.detail ?? payload.message ?? payload.error
        : payload
      if (typeof detail === 'string' && detail.trim()) message = detail.trim()
    } catch {
      // The response body may be plain text.
    }
    throw new Error(message)
  }
}

export async function getResumeDateCounts() {
  const path = import.meta.env.DEV ? '/api/uploaded/date_count' : '/uploaded/date_count'
  const response = await apiFetch(`${API_BASE_URL}${path}`, { method: 'GET' })
  if (!response.ok) {
    throw new Error(`Could not load resume activity (${response.status}).`)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('The resume activity service returned an invalid response.')
  }

  const records = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? payload.upload_statistics ?? payload.data ?? payload.results ?? payload.date_counts
      : null
  if (!Array.isArray(records) || records.some((record) =>
    !record || typeof record !== 'object' || Array.isArray(record),
  )) {
    throw new Error('The resume activity service returned an invalid list of dates.')
  }

  return records
}

export async function getSearchDateCounts() {
  const path = import.meta.env.DEV
    ? '/api/user/analytics/searches'
    : '/user/analytics/searches'
  const response = await apiFetch(`${API_BASE_URL}${path}`, { method: 'GET' })
  if (!response.ok) {
    throw new Error(`Could not load search analytics (${response.status}).`)
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('The search analytics service returned an invalid response.')
  }

  const records = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? payload.searches ?? payload.search_statistics ?? payload.data ?? payload.results
      : null
  if (!Array.isArray(records) || records.some((record) =>
    !record || typeof record !== 'object' || Array.isArray(record),
  )) {
    throw new Error('The search analytics service returned an invalid list of dates.')
  }

  return records
}

async function saveResumeDownload(response, fallbackFilename) {
  if (!response.ok) {
    const body = await response.text()
    let detail = body.trim()
    try {
      const payload = JSON.parse(body)
      detail = payload?.detail ?? payload?.message ?? payload?.error ?? detail
    } catch {
      // The response body may be plain text.
    }
    throw new Error(
      typeof detail === 'string' && detail
        ? detail
        : `Resume download failed (${response.status}).`,
    )
  }

  const blob = await response.blob()
  if (!blob.size) throw new Error('The resume service returned an empty file.')

  const contentDisposition = response.headers.get('content-disposition') || ''
  const encodedFilename = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  const plainFilename = contentDisposition.match(/filename="?([^";]+)"?/i)?.[1]
  let filename = plainFilename || fallbackFilename
  if (encodedFilename) {
    try {
      filename = decodeURIComponent(encodedFilename)
    } catch {
      filename = plainFilename || fallbackFilename
    }
  }

  const downloadUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
}

export async function downloadResume(candidateId) {
  if (candidateId === null || candidateId === undefined || String(candidateId).trim() === '') {
    throw new Error('This resume does not have a candidate ID.')
  }

  let response
  try {
    response = await apiFetch(`${API_BASE_URL}/download_resume/${encodeURIComponent(candidateId)}`)
  } catch (error) {
    if (error.status === 401 || error.status === 403) throw error
    throw new Error('Unable to connect to the resume service.')
  }

  return saveResumeDownload(response, `candidate-${candidateId}-resume.pdf`)
}

export async function downloadDescriptionResume(sourceHash) {
  if (sourceHash === null || sourceHash === undefined || String(sourceHash).trim() === '') {
    throw new Error('This resume does not have a source hash.')
  }

  const params = new URLSearchParams({ source_hash: String(sourceHash) })
  let response
  try {
    response = await apiFetch(`${API_BASE_URL}/download/description_resume?${params.toString()}`)
  } catch (error) {
    if (error.status === 401 || error.status === 403) throw error
    throw new Error('Unable to connect to the resume service.')
  }

  return saveResumeDownload(response, `resume-${sourceHash}.pdf`)
}

export async function deleteResume(candidateId) {
  if (candidateId === null || candidateId === undefined || String(candidateId).trim() === '') {
    throw new Error('This resume does not have a candidate ID.')
  }

  const path = `/delete_resume/${encodeURIComponent(candidateId)}`
  let response
  try {
    response = await apiFetch(`${API_BASE_URL}${import.meta.env.DEV ? `/api${path}` : path}`, {
      method: 'DELETE',
    })
  } catch (error) {
    if (error.status === 401 || error.status === 403) throw error
    throw new Error('Unable to connect to the resume service.')
  }

  if (!response.ok) {
    const body = await response.text()
    let detail = body.trim()
    try {
      const payload = JSON.parse(body)
      detail = payload?.detail ?? payload?.message ?? payload?.error ?? detail
    } catch {
      // The response body may be plain text.
    }
    throw new Error(
      typeof detail === 'string' && detail
        ? detail
        : `Resume deletion failed (${response.status}).`,
    )
  }
}

export async function sendChatMessage(message, onText, options = {}) {
  const params = new URLSearchParams({ message })
  const chatApiPath = import.meta.env.DEV ? '/api/chat' : '/chat'
  const path = `${chatApiPath}?${params.toString()}`
  const response = await apiFetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    signal: options.signal,
  })
  if (!response.ok) {
    const body = (await response.text()).trim()
    let detail = body
    try {
      const payload = JSON.parse(body)
      if (payload && typeof payload === 'object') {
        detail = payload.detail ?? payload.message ?? payload.error ?? body
      } else if (typeof payload === 'string') {
        detail = payload
      }
    } catch {
      detail = body
    }
    throw new Error(
      typeof detail === 'string' && detail
        ? detail
        : `The chat service returned an error (${response.status}).`,
    )
  }
  const text = await readResponseStream(response, onText, {
    payloadKeys: ['answer', 'answers'],
    metadataKeys: ['route', 'resumes', 'follow_up_questions'],
    parsePlainJson: true,
  })
  await saveSearchCount('resume')
  return { response, text }
}

export async function searchResumesByDescription(description, options = {}) {
  const path = import.meta.env.DEV ? '/api/description' : '/description'
  const response = await apiFetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description }),
    signal: options.signal,
  })

  if (!response.ok) {
    const body = (await response.text()).trim()
    let detail = body
    try {
      const payload = JSON.parse(body)
      if (payload && typeof payload === 'object') {
        detail = payload.detail ?? payload.message ?? payload.error ?? body
      } else if (typeof payload === 'string') {
        detail = payload
      }
    } catch {
      detail = body
    }
    throw new Error(
      typeof detail === 'string' && detail
        ? detail
        : `The job description search failed (${response.status}).`,
    )
  }

  let matches
  try {
    matches = await response.json()
  } catch {
    throw new Error('The job description search returned an invalid response.')
  }
  if (!Array.isArray(matches) || matches.some((match) =>
    !match || typeof match !== 'object' || Array.isArray(match),
  )) {
    throw new Error('The job description search returned an invalid list of matches.')
  }

  await saveSearchCount('jobDescription')
  return matches
}
