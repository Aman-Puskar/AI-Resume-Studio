const STORAGE_KEY = 'resume-studio-search-analytics-v1'
export const SEARCH_ANALYTICS_UPDATED_EVENT = 'resume-studio-search-analytics-updated'

const SEARCH_COUNT_KEYS = {
  resume: 'resumeSearches',
  jobDescription: 'jobDescriptionSearches',
}

let memoryAnalytics = {}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function readAnalytics() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return memoryAnalytics

    const parsed = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Stored search analytics must be an object.')
    }

    memoryAnalytics = parsed
    return parsed
  } catch (error) {
    console.error('Could not read search analytics from local storage.', error)
    return memoryAnalytics
  }
}

function getCount(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0
}

export function getSearchAnalytics() {
  return readAnalytics()
}

export function recordSearchInput(searchType) {
  const countKey = SEARCH_COUNT_KEYS[searchType]
  if (!countKey) throw new Error(`Unknown search type: ${searchType}`)

  const analytics = readAnalytics()
  const dateKey = getLocalDateKey()
  const today = analytics[dateKey] && typeof analytics[dateKey] === 'object'
    ? analytics[dateKey]
    : {}
  const nextAnalytics = {
    ...analytics,
    [dateKey]: {
      resumeSearches: getCount(today.resumeSearches),
      jobDescriptionSearches: getCount(today.jobDescriptionSearches),
      [countKey]: getCount(today[countKey]) + 1,
    },
  }

  memoryAnalytics = nextAnalytics
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextAnalytics))
  } catch (error) {
    console.error('Could not persist search analytics to local storage.', error)
  }
  window.dispatchEvent(new Event(SEARCH_ANALYTICS_UPDATED_EVENT))
}
