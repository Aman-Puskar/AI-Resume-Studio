import { useEffect, useLayoutEffect, useState } from 'react'
import { AuthProvider } from './components/AuthContext'
import ChatPage from './components/ChatPage'
import DashboardPage from './components/DashboardPage'
import InterviewKitPage from './components/InterviewKitPage'
import JobDescriptionPage from './components/JobDescriptionPage'
import LoginPage from './components/LoginPage'
import MembersPage from './components/MembersPage'
import UploadedResumesPage from './components/UploadedResumesPage'
import UploadPage from './components/UploadPage'
import { useAuth } from './components/useAuth'
import { getResumeSelectionKey } from './resumeSelection'
import './styles/app.css'

const ADMIN_ONLY_PAGES = ['upload', 'members']
const THEME_STORAGE_KEY = 'resume-studio-theme'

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
  const { user, status, message, setMessage, login, logout } = useAuth()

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

  function handleSelectResume(resume) {
    const selectionKey = getResumeSelectionKey(resume)
    if (!selectionKey) return

    setSelectedResumes((current) => {
      const isSelected = current.some((selected) => getResumeSelectionKey(selected) === selectionKey)

      return isSelected
        ? current.filter((selected) => getResumeSelectionKey(selected) !== selectionKey)
        : [...current, resume]
    })
  }

  function handleRemoveResume(resume) {
    const selectionKey = getResumeSelectionKey(resume)
    if (!selectionKey) return
    setSelectedResumes((current) => current.filter(
      (selected) => getResumeSelectionKey(selected) !== selectionKey,
    ))
  }

  function handleLogin(...credentials) {
    setSelectedResumes([])
    return login(...credentials)
  }

  function handleLogout() {
    setSelectedResumes([])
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
    <DashboardPage
      user={user}
      page={page}
      theme={theme}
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
            />
          </div>
          <div className="page-transition" style={{ display: page === 'description' ? undefined : 'none' }}>
            <JobDescriptionPage
              selectedResumes={selectedResumes}
              onSelectResume={handleSelectResume}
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
                onRemoveResume={handleRemoveResume}
              />
            )}
            {page === 'members' && user.role === 'admin' && <MembersPage />}
            {page === 'interview-kit' && (
              <InterviewKitPage
                selectedResumes={selectedResumes}
                onRemoveResume={handleRemoveResume}
              />
            )}
          </div>
        </div>
      </>
    </DashboardPage>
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
