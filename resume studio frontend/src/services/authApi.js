const API_BASE_URL = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000')
const TOKEN_STORAGE_KEY = 'resume-assistant-access-token'
export const AUTH_UNAUTHORIZED_EVENT = 'resume-assistant:unauthorized'
const inFlightGetRequests = new Map()

function dispatchUnauthorized(error) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT, {
    detail: { message: error.message },
  }))
}

function getErrorMessage(payload, fallback) {
  if (typeof payload === 'string' && payload.trim()) return payload
  if (payload && typeof payload === 'object') {
    const detail = payload.detail ?? payload.message ?? payload.error
    if (typeof detail === 'string' && detail.trim()) return detail
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => item && typeof item === 'object' ? item.msg : '')
        .filter((message) => typeof message === 'string' && message)
      if (messages.length) return messages.join(' ')
    }
  }
  return fallback
}

export async function throwIfUnauthorized(response) {
  if (response.status !== 401 && response.status !== 403) return

  const text = await response.clone().text()
  let payload
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    payload = text
  }

  const error = new Error(getErrorMessage(payload, `Request failed (${response.status}).`))
  error.status = response.status
  dispatchUnauthorized(error)
  throw error
}

async function performRequestJson(requestUrl, options, fallback, notifyUnauthorized) {
  let response
  try {
    response = await fetch(requestUrl, options)
  } catch {
    throw new Error('Unable to connect to the authentication service.')
  }

  const text = await response.text()
  let payload
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    payload = text
  }

  if (!response.ok) {
    const error = new Error(getErrorMessage(payload, `${fallback} (${response.status}).`))
    error.status = response.status
    if (notifyUnauthorized && (response.status === 401 || response.status === 403)) {
      dispatchUnauthorized(error)
    }
    throw error
  }
  return payload
}

function requestJson(path, options, fallback) {
  const requestPath = import.meta.env.DEV ? `/api${path}` : path
  const requestUrl = `${API_BASE_URL}${requestPath}`
  const requestOptions = path === '/user/login'
    ? options
    : { ...options, headers: getAuthenticatedHeaders(options?.headers) }
  const notifyUnauthorized = path !== '/user/login'
  const method = (requestOptions?.method ?? 'GET').toUpperCase()
  const authorization = requestOptions?.headers?.Authorization ?? ''
  const requestKey = method === 'GET' ? `${requestUrl}\n${authorization}` : ''

  if (!requestKey) return performRequestJson(requestUrl, requestOptions, fallback, notifyUnauthorized)
  const existingRequest = inFlightGetRequests.get(requestKey)
  if (existingRequest) return existingRequest

  const request = performRequestJson(requestUrl, requestOptions, fallback, notifyUnauthorized)
  const sharedRequest = request.finally(() => {
    if (inFlightGetRequests.get(requestKey) === sharedRequest) {
      inFlightGetRequests.delete(requestKey)
    }
  })
  inFlightGetRequests.set(requestKey, sharedRequest)
  return sharedRequest
}

export async function loginAndGetUser(email, password) {
  const tokens = await requestJson('/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  }, 'Login failed')

  if (!tokens || typeof tokens.access_token !== 'string' || !tokens.access_token) {
    throw new Error('The login service returned an invalid access token.')
  }

  const loginUser = tokens.user && typeof tokens.user === 'object' && !Array.isArray(tokens.user)
    ? tokens.user
    : null
  const loginRole = tokens.role ?? loginUser?.role
  if (loginRole !== undefined && !['admin', 'user'].includes(loginRole)) {
    throw new Error('The login service returned an unsupported account role.')
  }

  sessionStorage.setItem(TOKEN_STORAGE_KEY, tokens.access_token)
  try {
    const user = await getCurrentUser(tokens.access_token)
    if (!user || typeof user !== 'object' || Array.isArray(user)) {
      throw new Error('The user service returned an unsupported account role.')
    }
    const verifiedRole = user.role
    if (
      (verifiedRole !== undefined && !['admin', 'user'].includes(verifiedRole))
      || (loginRole !== undefined && verifiedRole !== undefined && loginRole !== verifiedRole)
    ) {
      throw new Error('The user service returned an unsupported account role.')
    }

    const role = verifiedRole ?? loginRole
    if (!['admin', 'user'].includes(role)) {
      throw new Error('The user service returned an unsupported account role.')
    }
    return { ...user, role }
  } catch (error) {
    if (error.status === 401 || error.status === 403 || error.message.includes('unsupported account role')) {
      clearAccessToken()
    }
    throw error
  }
}

export function getCurrentUser(token = getAccessToken()) {
  if (!token) throw new Error('No access token is available.')
  return requestJson('/user/is_auth', {
    method: 'GET',
    headers: { Authorization: token },
  }, 'Could not verify your account')
}

export function registerUser({ name, username, email, password, role }) {
  const token = getAccessToken()
  if (!token) throw new Error('You must be signed in to add a user.')

  return requestJson('/user/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token,
    },
    body: JSON.stringify({ name, username, email, password, role }),
  }, 'User registration failed')
}

export function deleteUser(userId) {
  const token = getAccessToken()
  if (!token) throw new Error('You must be signed in to delete a user.')
  if (userId === null || userId === undefined || String(userId).trim() === '') {
    throw new Error('The selected user does not have an ID.')
  }

  return requestJson(`/user/delete/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token,
    },
    body: JSON.stringify({ user_id: userId }),
  }, 'User deletion failed')
}

export function updateUser(userId, { name, username, email, password, role }) {
  const token = getAccessToken()
  if (!token) throw new Error('You must be signed in to update a user.')
  if (userId === null || userId === undefined || String(userId).trim() === '') {
    throw new Error('The selected user does not have an ID.')
  }

  const user = { name, username, email, role }
  if (password) user.password = password

  return requestJson(`/user/update_user/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token,
    },
    body: JSON.stringify(user),
  }, 'User update failed')
}

export async function getMembers() {
  const token = getAccessToken()
  if (!token) throw new Error('You must be signed in to view users.')

  const members = await requestJson('/user/member_list', {
    method: 'GET',
    headers: { Authorization: token },
  }, 'Could not load users')

  if (!Array.isArray(members) || members.some((member) =>
    !member || typeof member !== 'object' || Array.isArray(member),
  )) {
    throw new Error('The user service returned an invalid list of users.')
  }

  return members
}

export function getAccessToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY)
}

export function getAuthenticatedHeaders(headers = {}) {
  const token = getAccessToken()
  return token ? { ...headers, Authorization: token } : headers
}

export function clearAccessToken() {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY)
}
