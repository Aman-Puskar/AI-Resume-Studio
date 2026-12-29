import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import AuthContext from './authStateContext'
import {
  AUTH_UNAUTHORIZED_EVENT,
  clearAccessToken,
  getAccessToken,
  getCurrentUser,
  loginAndGetUser,
} from '../services/authApi'
import Icon from './Icon'

function getSessionError(error) {
  if (error.status === 401 || error.status === 403) {
    return 'Your session has expired. Please sign in again.'
  }
  return error instanceof Error ? error.message : 'Unable to verify your session.'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => getAccessToken() ? 'checking' : 'unauthenticated')
  const [message, setMessage] = useState('')
  const [unauthorizedMessage, setUnauthorizedMessage] = useState('')
  const loginInProgress = useRef(false)
  const sessionCheckStarted = useRef(false)
  const statusRef = useRef(status)

  useLayoutEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    function handleUnauthorized(event) {
      if (statusRef.current !== 'authenticated') return
      setUnauthorizedMessage(event.detail?.message || 'Your session is no longer authorized.')
    }

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [])

  useEffect(() => {
    if (sessionCheckStarted.current) return
    sessionCheckStarted.current = true

    const token = getAccessToken()
    if (!token) return

    getCurrentUser(token)
      .then((authenticatedUser) => {
        if (!authenticatedUser || !['admin', 'user'].includes(authenticatedUser.role)) {
          clearAccessToken()
          throw new Error('The user service returned an unsupported account role.')
        }
        setUser(authenticatedUser)
        setStatus('authenticated')
      })
      .catch((error) => {
        if (error.status === 401 || error.status === 403 || error.message.includes('unsupported account role')) {
          clearAccessToken()
        }
        setMessage(getSessionError(error))
        setStatus('unauthenticated')
      })
  }, [])

  async function login(username, password) {
    if (loginInProgress.current) return
    loginInProgress.current = true
    setStatus('authenticating')
    setMessage('')
    setUser(null)
    clearAccessToken()

    try {
      const authenticatedUser = await loginAndGetUser(username, password)
      setUser(authenticatedUser)
      setStatus('authenticated')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Login failed. Please try again.')
      setStatus('unauthenticated')
    } finally {
      loginInProgress.current = false
    }
  }

  function logout() {
    clearAccessToken()
    setUser(null)
    setMessage('')
    setUnauthorizedMessage('')
    setStatus('unauthenticated')
  }

  function dismissUnauthorizedDialog() {
    setUnauthorizedMessage('')
  }

  return (
    <AuthContext.Provider value={{ user, status, message, setMessage, login, logout }}>
      {children}
      {unauthorizedMessage && (
        <div className="session-expired-backdrop">
          <section
            className="session-expired-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="session-expired-title"
            aria-describedby="session-expired-description"
          >
            <span className="session-expired-icon">
              <Icon name="lock" size={22} />
            </span>
            <h2 id="session-expired-title">Session Expired</h2>
            <p id="session-expired-description" className="session-expired-detail">
              {unauthorizedMessage}
            </p>
            <div className="session-expired-actions">
              <button className="session-expired-cancel" onClick={dismissUnauthorizedDialog}>
                Cancel
              </button>
              <button className="primary-button" onClick={logout} autoFocus>
                Login
              </button>
            </div>
          </section>
        </div>
      )}
    </AuthContext.Provider>
  )
}
