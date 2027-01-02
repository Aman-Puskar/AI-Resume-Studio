import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { getMembers } from '../services/authApi'
import { getResumeDateCounts, getSearchDateCounts, getUploadedResumes } from '../services/resumeApi'
import Icon from './Icon'
import PdfFileIcon from './PdfFileIcon'

const RESUME_ACTIVITY_DAYS = 7
const RECENT_RESUME_COUNT = 7
const SIDEBAR_COLLAPSED_STORAGE_KEY = 'resume-studio-sidebar-collapsed'
const LEGACY_SEARCH_ANALYTICS_STORAGE_KEY = 'resume-studio-search-analytics-v1'
const QUICK_TOOLS = [
  { icon: 'search', title: 'Search in Resumes', badge: 'AI', page: 'chat', tone: 'navy' },
  { icon: 'file', title: 'Search by JD', badge: 'AI', page: 'description', tone: 'orange' },
  { icon: 'chat', title: 'Interview Kit', badge: 'Open', page: 'interview-kit', tone: 'navy' },
]

function getResumeField(resume, fields) {
  const field = Object.entries(resume).find(([key, value]) => (
    fields.includes(key.replace(/[^a-z0-9]/gi, '').toLowerCase())
    && value !== null
    && value !== undefined
    && typeof value !== 'object'
    && String(value).trim()
  ))
  return field ? String(field[1]) : ''
}

function getNormalizedField(record, fields) {
  const field = Object.entries(record).find(([key]) =>
    fields.includes(key.replace(/[^a-z0-9]/gi, '').toLowerCase()),
  )
  return field ? field[1] : undefined
}

function getActivityNames(record) {
  const names = getNormalizedField(record, ['resumenames', 'resumesnames', 'filenames', 'names', 'resumes'])
  if (Array.isArray(names)) {
    return names.map((item) => {
      if (typeof item === 'string') return item
      if (!item || typeof item !== 'object' || Array.isArray(item)) return ''
      return String(getNormalizedField(item, ['resumename', 'filename', 'name']) ?? '')
    }).flatMap((name) => name.split(',').map((item) => item.trim()).filter(Boolean))
  }
  return typeof names === 'string'
    ? names.split(',').map((name) => name.trim()).filter(Boolean)
    : []
}

function formatActivityDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatActivityDateLabel(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

function getInitialSidebarCollapsed() {
  return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true'
}

function parseActivityDate(date) {
  const dayMonthYear = /^(\d{2})-(\d{2})-(\d{4})$/.exec(date)
  if (dayMonthYear) {
    const [, day, month, year] = dayMonthYear
    const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day))
    const parsedDate = new Date(timestamp)
    return parsedDate.getUTCDate() === Number(day)
      && parsedDate.getUTCMonth() === Number(month) - 1
      && parsedDate.getUTCFullYear() === Number(year)
      ? `${year}-${month}-${day}`
      : null
  }

  const timestamp = Date.parse(date)
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : null
}

function getRecentActivityDateKeys(referenceDate) {
  const today = new Date(referenceDate)
  today.setHours(0, 0, 0, 0)
  return Array.from({ length: RESUME_ACTIVITY_DAYS }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() - RESUME_ACTIVITY_DAYS + index + 1)
    return formatActivityDateKey(date)
  })
}

function normalizeActivity(records, referenceDate) {
  const recordsByDate = new Map()
  records.forEach((record) => {
    const date = getNormalizedField(record, ['date'])
    const count = getNormalizedField(record, ['totalresumes', 'totalresume', 'totalresumecount', 'resumecount', 'count'])
    const dateKey = typeof date === 'string' ? parseActivityDate(date) : null
    const total = typeof count === 'number'
      ? count
      : typeof count === 'string' && count.trim()
        ? Number(count)
        : NaN
    if (!dateKey || !Number.isInteger(total) || total < 0) {
      throw new Error('The resume activity service returned invalid date or count data.')
    }

    recordsByDate.set(dateKey, {
      dateKey,
      count: total,
      names: getActivityNames(record),
    })
  })

  return getRecentActivityDateKeys(referenceDate).map((dateKey) =>
    recordsByDate.get(dateKey) ?? { dateKey, count: 0, names: [] },
  )
}

function normalizeSearchActivity(records, referenceDate) {
  const recordsByDate = new Map()
  records.forEach((record) => {
    const rawDate = getNormalizedField(record, ['date'])
    const dateKey = typeof rawDate === 'string' ? parseActivityDate(rawDate) : null
    const rawResumeCount = getNormalizedField(record, ['resumesearch', 'resumesearches'])
    const rawJobDescriptionCount = getNormalizedField(record, ['jdsearch', 'jobdescriptionsearch', 'jobdescriptionsearches'])
    const resumeSearches = typeof rawResumeCount === 'number'
      ? rawResumeCount
      : typeof rawResumeCount === 'string' && rawResumeCount.trim()
        ? Number(rawResumeCount)
        : NaN
    const jobDescriptionSearches = typeof rawJobDescriptionCount === 'number'
      ? rawJobDescriptionCount
      : typeof rawJobDescriptionCount === 'string' && rawJobDescriptionCount.trim()
        ? Number(rawJobDescriptionCount)
        : NaN
    if (
      !dateKey
      || !Number.isInteger(resumeSearches)
      || resumeSearches < 0
      || !Number.isInteger(jobDescriptionSearches)
      || jobDescriptionSearches < 0
    ) {
      throw new Error('The search analytics service returned invalid date or count data.')
    }

    recordsByDate.set(dateKey, { dateKey, resumeSearches, jobDescriptionSearches })
  })

  return getRecentActivityDateKeys(referenceDate).map((dateKey) =>
    recordsByDate.get(dateKey) ?? { dateKey, resumeSearches: 0, jobDescriptionSearches: 0 },
  )
}

function DashboardStat({ label, value, isLoading, isUnavailable, error }) {
  return (
    <article className="dashboard-stat-card">
      <span className="dashboard-stat-label">{label}</span>
      {isLoading || isUnavailable ? (
        <span className="dashboard-stat-skeleton dashboard-skeleton" aria-label={`${label} data unavailable`} />
      ) : error ? (
        <span className="dashboard-stat-unavailable" title={error}>Unavailable</span>
      ) : (
        <strong className="dashboard-stat-value">{value}</strong>
      )}
    </article>
  )
}

function DashboardSearchStat({ counts, isLoading, error }) {
  function renderCount(count) {
    if (isLoading) {
      return <span className="dashboard-stat-skeleton dashboard-skeleton" aria-label="Loading search counts" />
    }
    if (error) {
      return <span className="dashboard-stat-unavailable" title={error}>Unavailable</span>
    }
    return <strong>{count}</strong>
  }

  return (
    <article className="dashboard-stat-card dashboard-search-stat-card">
      <span className="dashboard-stat-label">AI searches today</span>
      <div className="dashboard-search-stat-list">
        <div className="dashboard-search-stat-row">
          <span className="dashboard-search-stat-name">
            <Icon name="search" size={14} />
            Search in resumes
          </span>
          {renderCount(counts.resumeSearches)}
        </div>
        <div className="dashboard-search-stat-row">
          <span className="dashboard-search-stat-name">
            <Icon name="pdf" size={14} />
            Search by job description
          </span>
          {renderCount(counts.jobDescriptionSearches)}
        </div>
      </div>
    </article>
  )
}

function DashboardPage({
  user,
  page,
  theme,
  selectedResumes = [],
  selectedResumesLoading = false,
  selectedResumesError = '',
  onToggleTheme,
  onNavigate,
  onLogout,
  children,
}) {
  const isAdmin = user.role === 'admin'
  const isDashboardPage = page === 'dashboard'
  const [resumes, setResumes] = useState(null)
  const [resumeError, setResumeError] = useState('')
  const [resumeActivity, setResumeActivity] = useState(null)
  const [activityError, setActivityError] = useState('')
  const [showUploads, setShowUploads] = useState(true)
  const [showSearches, setShowSearches] = useState(true)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(getInitialSidebarCollapsed)
  const [isDemoOpen, setIsDemoOpen] = useState(false)
  const [members, setMembers] = useState(null)
  const [memberError, setMemberError] = useState('')
  const [searchActivity, setSearchActivity] = useState(null)
  const [searchActivityError, setSearchActivityError] = useState('')
  const [activityReferenceDate] = useState(() => new Date())
  const todayDateKey = formatActivityDateKey(activityReferenceDate)
  const displayName = [user.name, user.username, user.email]
    .find((value) => typeof value === 'string' && value.trim())?.trim() || 'there'
  const firstName = displayName.split('@')[0].split(/\s+/)[0]
  useEffect(() => {
    if (!isDemoOpen) return undefined

    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsDemoOpen(false)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDemoOpen])
  const initials = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(isSidebarCollapsed))
  }, [isSidebarCollapsed])

  useEffect(() => {
    window.localStorage.removeItem(LEGACY_SEARCH_ANALYTICS_STORAGE_KEY)
  }, [])

  useEffect(() => {
    if (!isDashboardPage) return undefined
    let isActive = true

    getUploadedResumes()
      .then((records) => {
        if (isActive) {
          setResumes(records)
          setResumeError('')
        }
      })
      .catch((error) => {
        if (isActive) {
          setResumeError(error instanceof Error ? error.message : 'Could not load uploaded resumes.')
        }
      })

    return () => {
      isActive = false
    }
  }, [isDashboardPage])

  useEffect(() => {
    if (!isDashboardPage) return undefined
    let isActive = true

    getSearchDateCounts()
      .then((records) => {
        if (isActive) {
          setSearchActivity(normalizeSearchActivity(records, activityReferenceDate))
          setSearchActivityError('')
        }
      })
      .catch((error) => {
        if (isActive) {
          setSearchActivityError(error instanceof Error ? error.message : 'Could not load search analytics.')
        }
      })

    return () => {
      isActive = false
    }
  }, [isDashboardPage, activityReferenceDate])

  useEffect(() => {
    if (!isDashboardPage) return undefined
    let isActive = true

    getResumeDateCounts()
      .then((records) => {
        if (isActive) {
          setResumeActivity(normalizeActivity(records, activityReferenceDate))
          setActivityError('')
        }
      })
      .catch((error) => {
        if (isActive) {
          setActivityError(error instanceof Error ? error.message : 'Could not load resume activity.')
        }
      })

    return () => {
      isActive = false
    }
  }, [isDashboardPage, activityReferenceDate])

  useEffect(() => {
    if (!isDashboardPage) return undefined
    let isActive = true
    getMembers()
      .then((records) => {
        if (isActive) {
          setMembers(records)
          setMemberError('')
        }
      })
      .catch((error) => {
        if (isActive) setMemberError(error instanceof Error ? error.message : 'Could not load users.')
      })

    return () => {
      isActive = false
    }
  }, [isDashboardPage])

  const recentResumes = resumes
    ? [...resumes]
      .sort((first, second) => {
        const firstDate = parseActivityDate(getResumeField(first, ['date']))
        const secondDate = parseActivityDate(getResumeField(second, ['date']))
        if (firstDate === secondDate) return 0
        if (!firstDate) return 1
        if (!secondDate) return -1
        return secondDate.localeCompare(firstDate)
      })
      .slice(0, RECENT_RESUME_COUNT)
    : []
  const todaySearchCounts = searchActivity?.find((item) => item.dateKey === todayDateKey)
    ?? { resumeSearches: 0, jobDescriptionSearches: 0 }
  const hasSearchActivity = searchActivity !== null && !searchActivityError
  const searchActivityByDate = new Map((searchActivity ?? []).map((item) => [item.dateKey, item]))
  const chartSearchActivity = (resumeActivity ?? []).map((item) => ({
    ...item,
    ...(searchActivityByDate.get(item.dateKey) ?? {
      resumeSearches: 0,
      jobDescriptionSearches: 0,
    }),
  }))
  const totalSearchCounts = chartSearchActivity.map((item) =>
    item.resumeSearches + item.jobDescriptionSearches,
  )
  const chartValues = [
    ...(showUploads ? (resumeActivity ?? []).map((item) => item.count) : []),
    ...(showSearches && hasSearchActivity ? totalSearchCounts : []),
  ]
  const chartMax = Math.max(
    1,
    ...chartValues,
  )
  const activityTickCount = Math.min(5, chartMax + 1)
  const activityTicks = Array.from({ length: activityTickCount }, (_, index) =>
    Math.round(chartMax * (activityTickCount - index - 1) / (activityTickCount - 1)),
  )

  return (
    <section className={`dashboard-layout${isSidebarCollapsed ? ' is-sidebar-collapsed' : ''}${isDashboardPage ? ' is-dashboard' : ' has-active-page'}`}>
      <aside className={`dashboard-sidebar${isSidebarCollapsed ? ' is-collapsed' : ''}`}>
        <div className="dashboard-sidebar-top">
          <button
            className="dashboard-brand"
            type="button"
            onClick={() => onNavigate('dashboard')}
            aria-label="Go to dashboard"
          >
            <img src="/resumestudio.png" alt="Resume Studio" />
          </button>
          <button
            className="dashboard-sidebar-collapse"
            type="button"
            onClick={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isSidebarCollapsed}
            aria-controls="workspace-sidebar-nav"
            title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon name={isSidebarCollapsed ? 'chevronRight' : 'chevronLeft'} size={18} weight="duotone" />
          </button>
        </div>

        <nav className="dashboard-nav" id="workspace-sidebar-nav" aria-label="Workspace navigation">
          <div className="dashboard-nav-group">
            <button
              className={`dashboard-nav-link${isDashboardPage ? ' is-active' : ''}`}
              type="button"
              onClick={() => onNavigate('dashboard')}
              aria-current={isDashboardPage ? 'page' : undefined}
              title="Dashboard"
            >
              <Icon name="home" size={19} weight="duotone" />
              <span>Dashboard</span>
            </button>
          </div>

          <div className="dashboard-nav-group">
            <span className="dashboard-nav-heading">AI tools</span>
            <button
              className={`dashboard-nav-link${page === 'chat' ? ' is-active' : ''}`}
              type="button"
              onClick={() => onNavigate('chat')}
              aria-current={page === 'chat' ? 'page' : undefined}
              title="Resume search"
            >
              <Icon name="search" size={19} weight="duotone" />
              <span>Resume search</span>
            </button>
            <button
              className={`dashboard-nav-link${page === 'description' ? ' is-active' : ''}`}
              type="button"
              onClick={() => onNavigate('description')}
              aria-current={page === 'description' ? 'page' : undefined}
              title="JD match"
            >
              <Icon name="pdf" size={19} weight="duotone" />
              <span>JD match</span>
            </button>
            <button
              className={`dashboard-nav-link${page === 'interview-kit' ? ' is-active' : ''}`}
              type="button"
              onClick={() => onNavigate('interview-kit')}
              aria-current={page === 'interview-kit' ? 'page' : undefined}
              title="Interview Kit"
            >
              <Icon name="chat" size={19} weight="duotone" />
              <span>Interview Kit</span>
            </button>
          </div>

          <div className="dashboard-nav-group">
            <span className="dashboard-nav-heading">Workspace</span>
            {isAdmin && (
              <button
                className={`dashboard-nav-link${page === 'upload' ? ' is-active' : ''}`}
                type="button"
                onClick={() => onNavigate('upload')}
                aria-current={page === 'upload' ? 'page' : undefined}
                title="Upload"
              >
                <Icon name="upload" size={19} weight="duotone" />
                <span>Upload</span>
              </button>
            )}
            <button
              className={`dashboard-nav-link${page === 'uploaded-resumes' ? ' is-active' : ''}`}
              type="button"
              onClick={() => onNavigate('uploaded-resumes')}
              aria-current={page === 'uploaded-resumes' ? 'page' : undefined}
              title="All resumes"
            >
              <Icon name="files" size={19} weight="duotone" />
              <span>All resumes</span>
            </button>
            {isAdmin && (
              <button
                className={`dashboard-nav-link${page === 'members' ? ' is-active' : ''}`}
                type="button"
                onClick={() => onNavigate('members')}
                aria-current={page === 'members' ? 'page' : undefined}
                title="Users"
              >
                <Icon name="users" size={19} weight="duotone" />
                <span>Users</span>
              </button>
            )}
          </div>
        </nav>

        <button
          className="dashboard-nav-link dashboard-demo-button"
          type="button"
          onClick={() => setIsDemoOpen(true)}
          title="App demo"
        >
          <Icon name="play" size={19} weight="duotone" />
          <span>App demo</span>
        </button>

        <div className="dashboard-sidebar-footer">
          <span className="dashboard-user-avatar" aria-hidden="true" title={displayName}>{initials}</span>
          <div className="dashboard-user-details">
            <span className="dashboard-user-name" title={displayName}>{displayName}</span>
            <span className="dashboard-user-role">{isAdmin ? 'Admin' : 'User'}</span>
          </div>
          <div className="dashboard-sidebar-actions">
            <button
              className="dashboard-theme-toggle"
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              aria-pressed={theme === 'dark'}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} />
            </button>
            <button className="dashboard-logout" type="button" onClick={onLogout} aria-label="Log out" title="Log out">
              <Icon name="logout" size={19} />
            </button>
          </div>
        </div>
      </aside>

      <main
        className="dashboard-content"
        style={{ display: isDashboardPage ? undefined : 'none' }}
      >
        <>
        <header className="dashboard-welcome">
          <div>
            <h1>Welcome back, {firstName}</h1>
            <p>Pick an AI tool to start hiring faster.</p>
          </div>
          {isAdmin && (
            <button className="dashboard-upload-button" type="button" onClick={() => onNavigate('upload')}>
              <Icon name="upload" size={18} />
              Upload resumes
            </button>
          )}
        </header>

        <section className="dashboard-stats" aria-label="Workspace summary">
          <DashboardStat
            label="Resumes"
            value={resumes?.length ?? 0}
            isLoading={resumes === null && !resumeError}
            error={resumeError}
          />
          <DashboardSearchStat
            counts={todaySearchCounts}
            isLoading={searchActivity === null && !searchActivityError}
            error={searchActivityError}
          />
          <DashboardStat
            label="Selected resumes"
            value={selectedResumes.length}
            isLoading={selectedResumesLoading}
            error={selectedResumesError}
          />
          <DashboardStat
            label="Team"
            value={members?.length ?? 0}
            isLoading={members === null && !memberError}
            error={memberError}
          />
        </section>

        {(resumeError || memberError || searchActivityError) && (
          <p className="dashboard-data-error" role="alert">
            {[resumeError, memberError, searchActivityError].filter(Boolean).join(' ')}
          </p>
        )}

        <section className="dashboard-tool-grid" aria-label="AI tools">
          {QUICK_TOOLS.map((tool) => (
            <button
              className={`dashboard-tool-card is-${tool.tone}${tool.placeholder ? ' is-placeholder' : ''}`}
              key={tool.title}
              type="button"
              onClick={tool.page ? () => onNavigate(tool.page) : undefined}
              disabled={tool.placeholder}
              aria-label={tool.placeholder ? `${tool.title}, unavailable` : tool.title}
            >
              <span className="dashboard-tool-icon"><Icon name={tool.icon} size={22} /></span>
              <span className="dashboard-tool-title">{tool.title}</span>
              {tool.badge
                ? <span className="dashboard-tool-badge">{tool.badge}</span>
                : <span className="dashboard-tool-badge-skeleton dashboard-skeleton" aria-hidden="true" />}
            </button>
          ))}
        </section>

        <div className="dashboard-lower-grid">
          <section className="dashboard-panel dashboard-activity-panel">
            <div className="dashboard-panel-heading">
              <h2>Resume &amp; Search Analytics</h2>
            </div>
            <div className="dashboard-activity-legend" role="group" aria-label="Chart series">
              <label>
                <input
                  type="checkbox"
                  checked={showUploads}
                  onChange={(event) => setShowUploads(event.target.checked)}
                />
                <i className="is-resumes" aria-hidden="true" />
                <span>Resume uploads</span>
              </label>
              <label>
                <input
                  className="is-searches"
                  type="checkbox"
                  checked={showSearches}
                  onChange={(event) => setShowSearches(event.target.checked)}
                />
                <i className="is-searches" aria-hidden="true" />
                <span>AI searches</span>
              </label>
            </div>
            {resumeActivity === null && !activityError ? (
              <div className="dashboard-chart-skeleton" role="status" aria-label="Loading resume activity">
                <div className="dashboard-chart-grid-lines" aria-hidden="true">
                  <i /><i /><i /><i />
                </div>
                <div className="dashboard-chart-bars" aria-hidden="true">
                  {Array.from({ length: RESUME_ACTIVITY_DAYS }, (_, index) => (
                    <i className="dashboard-skeleton" key={index} />
                  ))}
                </div>
              </div>
            ) : activityError ? (
              <p className="dashboard-recent-message" role="alert">{activityError}</p>
            ) : resumeActivity.length === 0 ? (
              <p className="dashboard-recent-message">No resume upload activity found.</p>
            ) : (
              <div
                className="dashboard-bar-chart"
                role="group"
                aria-label={
                  showUploads && showSearches && hasSearchActivity
                    ? 'Resume uploads and AI searches by date'
                    : showUploads
                      ? 'Resume uploads by date'
                      : showSearches && hasSearchActivity
                        ? 'AI searches by date'
                        : 'No chart series selected'
                }
              >
                <div className="dashboard-chart-y-axis" aria-hidden="true">
                  {activityTicks.map((tick, index) => <span key={index}>{tick}</span>)}
                </div>
                <div className="dashboard-chart-main">
                  <div className="dashboard-chart-plot">
                    {activityTicks.map((tick, index) => (
                      <i
                        className="dashboard-chart-gridline"
                        key={`${tick}-${index}`}
                        style={{
                          bottom: `${(activityTicks.length - index - 1) / (activityTicks.length - 1) * 100}%`,
                        }}
                        aria-hidden="true"
                      />
                    ))}
                    {showSearches && hasSearchActivity && (
                      <svg
                        className="dashboard-search-lines"
                        viewBox="0 0 1000 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <polyline
                          className="dashboard-search-line"
                          pathLength={1}
                          points={totalSearchCounts.map((count, index) => (
                            `${((index + 0.5) * 1000) / RESUME_ACTIVITY_DAYS},${100 - (count / chartMax * 100)}`
                          )).join(' ')}
                        />
                      </svg>
                    )}
                    {showUploads && (
                      <div className="dashboard-chart-bars">
                        {resumeActivity.map((item, index) => {
                          const barHeight = item.count === 0 ? 1 : Math.max(4, item.count / chartMax * 100)
                          const tooltipId = `resume-activity-tooltip-${index}`
                          return (
                            <div
                              className="dashboard-chart-bar-item"
                              key={`${item.dateKey}-${index}`}
                              style={{ '--bar-height': `${barHeight}%` }}
                            >
                              <button
                                className="dashboard-chart-bar"
                                type="button"
                                style={{ height: `${barHeight}%`, '--bar-delay': `${index * 80}ms` }}
                                aria-label={`${item.dateKey}: ${item.count} resumes uploaded${item.names.length ? `. Resumes: ${item.names.join(', ')}` : ''}`}
                                aria-describedby={tooltipId}
                              />
                              <span
                                className={`dashboard-chart-tooltip${barHeight >= 50 ? ' is-below-bar' : ''}`}
                                id={tooltipId}
                                role="tooltip"
                              >
                                <span className="dashboard-chart-tooltip-heading">
                                  <strong>{item.dateKey}</strong>
                                  <strong>{item.count} {item.count === 1 ? 'resume' : 'resumes'}</strong>
                                </span>
                                {item.count === 0
                                  ? <span className="dashboard-chart-no-records">No records</span>
                                  : (
                                    <span className="dashboard-chart-tooltip-names">
                                      {item.names.map((name, nameIndex) => (
                                        <span className="dashboard-chart-name-chip" key={`${name}-${nameIndex}`}>{name}</span>
                                      ))}
                                    </span>
                                  )}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                    {showSearches && hasSearchActivity && (
                      <div className="dashboard-search-points">
                        {chartSearchActivity.map((item, index) => (
                          <div className="dashboard-search-point-column" key={item.dateKey}>
                            <button
                              className="dashboard-search-dot"
                              type="button"
                              style={{
                                left: '50%',
                                bottom: `calc(${totalSearchCounts[index] / chartMax * 100}% - 5px)`,
                                '--dot-delay': `${300 + index * 80}ms`,
                              }}
                              aria-label={`AI searches on ${item.dateKey}: ${item.resumeSearches} resume searches and ${item.jobDescriptionSearches} job description searches`}
                              aria-describedby={`ai-search-tooltip-${index}`}
                            >
                              <span className="dashboard-search-tooltip" id={`ai-search-tooltip-${index}`} role="tooltip">
                                <strong>{item.dateKey}</strong>
                                <span>Search in resumes: {item.resumeSearches}</span>
                                <span>Search by job description: {item.jobDescriptionSearches}</span>
                              </span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {!showUploads && !showSearches && (
                      <p className="dashboard-chart-empty-state">Select a series to display.</p>
                    )}
                  </div>
                  <div className="dashboard-chart-date-row" aria-label="Chart dates">
                    {resumeActivity.map((item) => (
                      <span className="dashboard-chart-date" key={item.dateKey} title={item.dateKey}>
                        {formatActivityDateLabel(item.dateKey)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="dashboard-panel dashboard-recent-panel">
            <div className="dashboard-panel-heading">
              <h2>Recent resumes</h2>
              <button type="button" onClick={() => onNavigate('uploaded-resumes')}>View all</button>
            </div>
            {resumes === null && !resumeError ? (
              <div className="dashboard-recent-skeleton" aria-label="Loading resumes" role="status">
                {Array.from({ length: RECENT_RESUME_COUNT }, (_, index) => (
                  <div className="dashboard-recent-skeleton-row" key={index}>
                    <i className="dashboard-skeleton" />
                    <i className="dashboard-skeleton" />
                    <i className="dashboard-skeleton" />
                  </div>
                ))}
              </div>
            ) : resumeError ? (
              <p className="dashboard-recent-message">Resumes could not be loaded.</p>
            ) : recentResumes.length === 0 ? (
              <p className="dashboard-recent-message">No uploaded resumes found.</p>
            ) : (
              <div className="dashboard-recent-list">
                {recentResumes.map((resume, index) => {
                  const name = getResumeField(resume, ['candidatename', 'candidate', 'fullname', 'name', 'filename', 'resumename'])
                  const role = getResumeField(resume, ['currentrole', 'jobtitle', 'position', 'designation', 'role'])
                  const rawDate = getResumeField(resume, ['date'])
                  const dateKey = parseActivityDate(rawDate)
                  const dateLabel = dateKey ? dateKey.split('-').reverse().join('-') : 'Date unavailable'
                  return (
                    <div className="dashboard-resume-row" key={resume.id ?? resume.resume_id ?? index}>
                      <span className="dashboard-resume-name">
                        <PdfFileIcon size={10} className="pdf-file-icon--tiny" />
                        <span>{name || 'Uploaded resume'}</span>
                      </span>
                      {role
                        ? <span className="dashboard-resume-role">{role}</span>
                        : <span className="dashboard-resume-role-skeleton dashboard-skeleton" aria-label="Role data unavailable" />}
                      <span className="dashboard-resume-date" title={dateLabel}>{dateLabel}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
        </>
      </main>
      <div
        className={`dashboard-page-workspace is-page-${page}`}
        style={{ display: isDashboardPage ? 'none' : undefined }}
      >
        {children}
      </div>
      {isDemoOpen && createPortal(
        <div
          className="app-demo-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsDemoOpen(false)
          }}
        >
          <section
            className="app-demo-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-demo-title"
          >
            <header className="app-demo-dialog-header">
              <h2 id="app-demo-title">Resume Studio app demo</h2>
              <button
                className="app-demo-close"
                type="button"
                onClick={() => setIsDemoOpen(false)}
                aria-label="Close app demo"
                title="Close app demo"
                autoFocus
              >
                <Icon name="close" size={20} />
              </button>
            </header>
            <video
              className="app-demo-video"
              controls
              autoPlay
              playsInline
              preload="metadata"
            >
              <source src="/resume_studio_promo.mp4" type="video/mp4" />
              Your browser does not support embedded videos.
            </video>
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}

export default DashboardPage
