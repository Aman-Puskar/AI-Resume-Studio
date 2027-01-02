import { createPortal } from 'react-dom'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AuthProvider } from './components/AuthContext'
import ChatPage from './components/ChatPage'
import DashboardPage from './components/DashboardPage'
import Icon from './components/Icon'
import InterviewKitPage from './components/InterviewKitPage'
import JobDescriptionPage from './components/JobDescriptionPage'
import LoginPage from './components/LoginPage'
import MembersPage from './components/MembersPage'
import UploadedResumesPage from './components/UploadedResumesPage'
import UploadPage from './components/UploadPage'
import { useAuth } from './components/useAuth'
import { getResumeSelectionKey } from './resumeSelection'
import {
  deleteSavedResumeSelection,
  getCandidateProfileSummary,
  getSavedResumeSelections,
  getUploadedResumes,
  saveResumeSelection,
} from './services/resumeApi'
import './styles/app.css'

const ADMIN_ONLY_PAGES = ['upload', 'members']
const THEME_STORAGE_KEY = 'resume-studio-theme'

function getResumeFieldValue(resume, fieldNames) {
  if (!resume || typeof resume !== 'object') return ''
  const fieldKey = Object.keys(resume).find(
    (key) => fieldNames.includes(key.replace(/[^a-z0-9]/gi, '').toLowerCase()),
  )
  const value = fieldKey ? resume[fieldKey] : null
  return typeof value === 'string' ? value.trim() : ''
}

function getResumeSavePayload(selection, records) {
  const attachmentId = String(selection.attachmentId ?? '').trim()
  const suppliedSourceHash = selection.attachmentType === 'sourceHash' ? attachmentId : ''
  const record = records.find((item) => {
    if (suppliedSourceHash) {
      return getResumeFieldValue(item, ['sourcehash']).toLowerCase() === suppliedSourceHash.toLowerCase()
    }
    return selection.attachmentType === 'candidateId'
      && getResumeFieldValue(item, ['candidateid']) === attachmentId
  })

  const sourceHash = suppliedSourceHash || getResumeFieldValue(record, ['sourcehash'])
  const candidateName = getResumeFieldValue(selection, ['candidatename', 'candidate', 'fullname', 'name'])
    || getResumeFieldValue(record, ['candidatename', 'candidate', 'fullname', 'name'])
  const jobTitle = getResumeFieldValue(selection, ['jobtitle', 'position', 'designation', 'role'])
    || getResumeFieldValue(record, ['jobtitle', 'position', 'designation', 'role'])
  const resumeName = getResumeFieldValue(selection, ['resumename', 'filename', 'originalfilename'])
    || getResumeFieldValue(record, ['resumename', 'resumefilename', 'filename', 'originalfilename'])

  return {
    candidate_name: candidateName,
    job_title: jobTitle,
    resume_name: resumeName,
    source_hash: sourceHash,
  }
}

function normalizeSavedResumeSelections(records) {
  return records.map((record) => {
    const sourceHash = getResumeFieldValue(record, ['sourcehash'])
    const resumeName = getResumeFieldValue(record, ['resumename', 'resumefilename', 'filename'])
    if (!sourceHash || !resumeName) {
      throw new Error('The saved resumes service returned a record without a resume name or source hash.')
    }

    return {
      candidateName: getResumeFieldValue(record, ['candidatename', 'candidate', 'fullname', 'name']),
      jobTitle: getResumeFieldValue(record, ['jobtitle', 'position', 'designation', 'role']),
      resumeName,
      attachmentType: 'sourceHash',
      attachmentId: sourceHash,
    }
  })
}

function getInitialTheme() {
  return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

function getInitialPage() {
  const path = window.location.pathname.replace(/\/+$/, '')
  if (!path || path === '/login') return 'login'
  if (path === '/dashboard' || path === '/admin' || path === '/user' || path === '/member') {
    return 'dashboard'
  }
  return path === '/upload' || path === '/chat' || path === '/description' || path === '/interview-kit'
    || path === '/uploaded-resumes' || path === '/members'
    ? path.slice(1)
    : 'login'
}

function AppContent() {
  const [page, setPage] = useState(getInitialPage)
  const [theme, setTheme] = useState(getInitialTheme)
  const [selectedResumes, setSelectedResumes] = useState([])
  const [profileSummaryCache, setProfileSummaryCache] = useState({})
  const [profileSummaryCacheEpochValue, setProfileSummaryCacheEpochValue] = useState(0)
  const [selectionFeedback, setSelectionFeedback] = useState(null)
  const [savedResumesLoading, setSavedResumesLoading] = useState(false)
  const [savedResumesError, setSavedResumesError] = useState('')
  const pendingSelectionKeys = useRef(new Set())
  const pendingRemovalKeys = useRef(new Set())
  const profileSummaryCacheRef = useRef({})
  const profileSummaryRequestsRef = useRef(new Map())
  const profileSummaryCacheEpoch = useRef(0)
  const { user, status, message, setMessage, login, logout } = useAuth()
  const hasLoadedSavedResumes = useRef(false)

  const loadCandidateProfileSummary = useCallback((sourceHash, epoch) => {
    if (epoch !== profileSummaryCacheEpoch.current) {
      return Promise.reject(new Error('The session changed before the profile summary could load.'))
    }
    if (Object.prototype.hasOwnProperty.call(profileSummaryCacheRef.current, sourceHash)) {
      return Promise.resolve(profileSummaryCacheRef.current[sourceHash])
    }

    const pendingRequest = profileSummaryRequestsRef.current.get(sourceHash)
    if (pendingRequest) return pendingRequest.promise

    const controller = new AbortController()
    let request
    request = getCandidateProfileSummary(sourceHash, { signal: controller.signal })
      .then((summary) => {
        if (epoch === profileSummaryCacheEpoch.current) {
          const nextCache = { ...profileSummaryCacheRef.current, [sourceHash]: summary }
          profileSummaryCacheRef.current = nextCache
          setProfileSummaryCache(nextCache)
        }
        return summary
      })
      .finally(() => {
        if (profileSummaryRequestsRef.current.get(sourceHash)?.promise === request) {
          profileSummaryRequestsRef.current.delete(sourceHash)
        }
      })
    profileSummaryRequestsRef.current.set(sourceHash, { promise: request, controller })
    return request
  }, [])

  function clearProfileSummaryCache() {
    profileSummaryCacheEpoch.current += 1
    setProfileSummaryCacheEpochValue(profileSummaryCacheEpoch.current)
    profileSummaryRequestsRef.current.forEach(({ controller }) => controller.abort())
    profileSummaryRequestsRef.current.clear()
    profileSummaryCacheRef.current = {}
    setProfileSummaryCache({})
  }

  useEffect(() => {
    if (!selectionFeedback) return undefined

    const timeout = window.setTimeout(() => setSelectionFeedback(null), 3500)
    return () => window.clearTimeout(timeout)
  }, [selectionFeedback])

  useEffect(() => {
    if (status !== 'authenticated' || !user) return undefined
    const isInterviewKitOpen = page === 'interview-kit'
    if (hasLoadedSavedResumes.current && !isInterviewKitOpen) return undefined
    hasLoadedSavedResumes.current = true

    let isActive = true
    setSavedResumesLoading(true)
    setSavedResumesError('')

    const loadSavedResumes = async () => {
      try {
        const records = await getSavedResumeSelections()
        const normalizedSelections = normalizeSavedResumeSelections(records)
        if (isActive) setSelectedResumes(normalizedSelections)
      } catch (error) {
        if (!isActive) return
        const messageText = error instanceof Error
          ? error.message
          : 'Could not load saved resumes.'
        setSavedResumesError(messageText)
        setSelectionFeedback({ type: 'error', message: messageText })
      } finally {
        if (isActive) setSavedResumesLoading(false)
      }
    }

    loadSavedResumes()
    return () => {
      isActive = false
    }
  }, [page, status, user])

  useLayoutEffect(() => {
    const activeTheme = status === 'authenticated' ? theme : 'light'
    document.documentElement.dataset.theme = activeTheme
    if (status === 'authenticated') {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    }
  }, [status, theme])

  useEffect(() => {
    const scrollTimeouts = new Map()

    function showScrollbar(event) {
      const scroller = event.target === document ? document.documentElement : event.target
      if (!(scroller instanceof HTMLElement)) return

      scroller.classList.add('is-scrolling')
      const previousTimeout = scrollTimeouts.get(scroller)
      if (previousTimeout !== undefined) window.clearTimeout(previousTimeout)

      const timeout = window.setTimeout(() => {
        scroller.classList.remove('is-scrolling')
        scrollTimeouts.delete(scroller)
      }, 700)
      scrollTimeouts.set(scroller, timeout)
    }

    document.addEventListener('scroll', showScrollbar, { capture: true, passive: true })
    return () => {
      document.removeEventListener('scroll', showScrollbar, true)
      scrollTimeouts.forEach((timeout, scroller) => {
        window.clearTimeout(timeout)
        scroller.classList.remove('is-scrolling')
      })
    }
  }, [])

  useEffect(() => {
    const handlePopState = () => setPage(getInitialPage())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useLayoutEffect(() => {
    if (status === 'checking' || status === 'authenticating') return

    const replacePage = (nextPage) => {
      const path = `/${nextPage}`
      if (window.location.pathname !== path) {
        window.history.replaceState({}, '', path)
      }
      setPage(nextPage)
    }

    if (!user && (page !== 'login' || window.location.pathname !== '/login')) {
      replacePage('login')
    } else if (
      user
      && (
        page === 'login'
        || (page === 'dashboard' && window.location.pathname !== '/dashboard')
        || (ADMIN_ONLY_PAGES.includes(page) && user.role !== 'admin')
      )
    ) {
      replacePage('dashboard')
    }
  }, [page, status, user])

  function navigate(nextPage) {
    const path = `/${nextPage}`
    window.history.pushState({}, '', path)
    setPage(nextPage)
  }

  async function handleSelectResume(resume) {
    const selectionKey = getResumeSelectionKey(resume)
    if (!selectionKey) return

    if (selectedResumes.some((selected) => getResumeSelectionKey(selected) === selectionKey)) {
      return
    }
    if (pendingSelectionKeys.current.has(selectionKey)) return

    pendingSelectionKeys.current.add(selectionKey)
    setSelectionFeedback(null)
    try {
      const needsRecord = !getResumeFieldValue(resume, ['candidatename', 'candidate', 'fullname', 'name'])
        || !getResumeFieldValue(resume, ['jobtitle', 'position', 'designation', 'role'])
        || !getResumeFieldValue(resume, ['resumename', 'filename', 'originalfilename'])
        || resume.attachmentType !== 'sourceHash'
        || !String(resume.attachmentId ?? '').trim()
      const records = needsRecord ? await getUploadedResumes() : []
      const payload = getResumeSavePayload(resume, records)
      await saveResumeSelection(payload)
      let savedRecords
      try {
        savedRecords = await getSavedResumeSelections()
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Could not reload saved resumes.'
        throw new Error(`Resume was saved, but the selected-resume list could not be refreshed: ${reason}`)
      }
      setSelectedResumes(normalizeSavedResumeSelections(savedRecords))
      setSelectionFeedback({ type: 'success', message: 'Resume selected successfully.' })
    } catch (error) {
      setSelectionFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not select this resume. Please try again.',
      })
    } finally {
      pendingSelectionKeys.current.delete(selectionKey)
    }
  }

  function handleRemoveResume(resume) {
    const selectionKey = getResumeSelectionKey(resume)
    if (!selectionKey) return
    setSelectedResumes((current) => current.filter(
      (selected) => getResumeSelectionKey(selected) !== selectionKey,
    ))
  }

  async function handleDeselectResume(resume) {
    const selectionKey = getResumeSelectionKey(resume)
    const sourceHash = resume.attachmentType === 'sourceHash'
      ? String(resume.attachmentId ?? '').trim()
      : ''
    if (!selectionKey || !sourceHash || pendingRemovalKeys.current.has(selectionKey)) return

    pendingRemovalKeys.current.add(selectionKey)
    setSelectionFeedback(null)
    try {
      await deleteSavedResumeSelection(sourceHash)
      handleRemoveResume(resume)
      setSelectionFeedback({ type: 'success', message: 'Resume removed from Interview Kit.' })
    } catch (error) {
      setSelectionFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not remove this saved resume.',
      })
    } finally {
      pendingRemovalKeys.current.delete(selectionKey)
    }
  }

  function handleLogin(...credentials) {
    setSelectedResumes([])
    clearProfileSummaryCache()
    setSelectionFeedback(null)
    setSavedResumesError('')
    hasLoadedSavedResumes.current = false
    pendingSelectionKeys.current.clear()
    pendingRemovalKeys.current.clear()
    return login(...credentials)
  }

  function handleLogout() {
    setSelectedResumes([])
    clearProfileSummaryCache()
    setSelectionFeedback(null)
    setSavedResumesError('')
    setSavedResumesLoading(false)
    hasLoadedSavedResumes.current = false
    pendingSelectionKeys.current.clear()
    pendingRemovalKeys.current.clear()
    logout()
    navigate('login')
  }

  if (status === 'checking') {
    return (
      <div className="auth-loading auth-screen" role="status">
        <span className="spinner" /> Checking your session...
      </div>
    )
  }

  if (!user || status !== 'authenticated') {
    return (
      <LoginPage
        onLogin={handleLogin}
        isLoading={status === 'authenticating'}
        message={message}
        onClearMessage={() => setMessage('')}
      />
    )
  }

  return (
    <>
      <DashboardPage
        user={user}
        page={page}
        theme={theme}
        selectedResumes={selectedResumes}
        selectedResumesLoading={savedResumesLoading}
        selectedResumesError={savedResumesError}
        onToggleTheme={() => setTheme((currentTheme) => currentTheme === 'dark' ? 'light' : 'dark')}
        onNavigate={navigate}
        onLogout={handleLogout}
      >
        <>
          <div
            className={page === 'chat' || page === 'description' ? 'chat-main dashboard-subpage-main' : 'main dashboard-subpage-main'}
            style={{ display: page === 'chat' || page === 'description' ? undefined : 'none' }}
          >
            <div className="page-transition" style={{ display: page === 'chat' ? undefined : 'none' }}>
              <ChatPage
                user={user}
                selectedResumes={selectedResumes}
                onSelectResume={handleSelectResume}
                onDeselectResume={handleDeselectResume}
              />
            </div>
            <div className="page-transition" style={{ display: page === 'description' ? undefined : 'none' }}>
              <JobDescriptionPage
                selectedResumes={selectedResumes}
                onSelectResume={handleSelectResume}
                onDeselectResume={handleDeselectResume}
              />
            </div>
          </div>
          <div
            key={page}
            className={`main dashboard-subpage-main${page === 'upload' ? ' upload-main' : ''}${page === 'uploaded-resumes' ? ' uploaded-resumes-main' : ''}`}
            style={{ display: page === 'chat' || page === 'description' ? 'none' : undefined }}
          >
            <div
              className={`page-transition inner-page-frame${page === 'upload' ? ' upload-page-frame' : ''}${page === 'uploaded-resumes' ? ' uploaded-resumes-frame' : ''}${page === 'interview-kit' ? ' interview-kit-frame' : ''}`}
            >
              {page === 'upload' && user.role === 'admin' && <UploadPage />}
              {page === 'uploaded-resumes' && (
                <UploadedResumesPage
                  canDelete={user.role === 'admin'}
                  selectedResumes={selectedResumes}
                  onSelectResume={handleSelectResume}
                  onDeselectResume={handleDeselectResume}
                  onRemoveResume={handleRemoveResume}
                />
              )}
              {page === 'members' && user.role === 'admin' && <MembersPage />}
              {page === 'interview-kit' && (
                <InterviewKitPage
                  selectedResumes={selectedResumes}
                  profileSummaryCache={profileSummaryCache}
                  profileSummaryCacheEpoch={profileSummaryCacheEpochValue}
                  loadCandidateProfileSummary={loadCandidateProfileSummary}
                  isLoading={savedResumesLoading}
                  loadError={savedResumesError}
                  onDeselectResume={handleDeselectResume}
                />
              )}
            </div>
          </div>
        </>
      </DashboardPage>
      {selectionFeedback && createPortal(
        <div
          className={`user-action-toast${selectionFeedback.type === 'error' ? ' is-error' : ''}`}
          role={selectionFeedback.type === 'error' ? 'alert' : 'status'}
          aria-live={selectionFeedback.type === 'error' ? 'assertive' : 'polite'}
        >
          <Icon name={selectionFeedback.type === 'error' ? 'warning' : 'check'} size={18} />
          <span>{selectionFeedback.message}</span>
          <button type="button" onClick={() => setSelectionFeedback(null)} aria-label="Dismiss notification">
            <Icon name="close" size={16} />
          </button>
        </div>,
        document.body,
      )}
    </>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

export default App
