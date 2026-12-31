import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

const ADMIN_MENU_ITEMS = [
  { label: 'Home', icon: 'home', action: 'home' },
  { label: 'Search in Resumes', icon: 'search', page: 'chat' },
  { label: 'Search by Job Description', icon: 'file', page: 'description' },
  { label: 'Interview Kit', icon: 'chat', page: 'interview-kit' },
  { label: 'Upload Resumes', icon: 'upload', page: 'upload' },
  { label: 'Users', icon: 'users', page: 'members' },
  { label: 'View All Uploaded Resumes', icon: 'files', page: 'uploaded-resumes' },
  { label: 'Logout', icon: 'logout', action: 'logout' },
]

const USER_MENU_ITEMS = [
  { label: 'Home', icon: 'home', action: 'home' },
  { label: 'Search in Resumes', icon: 'search', page: 'chat' },
  { label: 'Search by Job Description', icon: 'file', page: 'description' },
  { label: 'Interview Kit', icon: 'chat', page: 'interview-kit' },
  { label: 'View All Uploaded Resumes', icon: 'files', page: 'uploaded-resumes' },
  { label: 'Logout', icon: 'logout', action: 'logout' },
]

const PAGE_LABELS = {
  dashboard: 'Dashboard',
  chat: 'Search in Resumes',
  description: 'Search by Job Description',
  'interview-kit': 'Interview Kit',
  upload: 'Upload Resumes',
  'uploaded-resumes': 'Uploaded Resumes',
  members: 'Users',
}

function AppHeader({ onHome, onLogout, onNavigate, page, user }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const isDashboardPage = page === 'dashboard'
  const currentPageLabel = PAGE_LABELS[page] ?? 'Dashboard'
  const menuItems = user?.role === 'admin'
    ? ADMIN_MENU_ITEMS
    : user?.role === 'user'
      ? USER_MENU_ITEMS
      : []
  const displayName = user?.name ?? user?.username ?? user?.email

  useEffect(() => {
    if (!isMenuOpen) return undefined

    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) setIsMenuOpen(false)
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') setIsMenuOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen])

  function selectMenuItem(item) {
    setIsMenuOpen(false)
    if (item.action === 'home') {
      onHome()
    } else if (item.action === 'logout') {
      onLogout()
    } else {
      onNavigate(item.page)
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-brand-group">
        <button
          className="topbar-brand"
          type="button"
          onClick={onHome}
          aria-label="Go to dashboard"
        >
          <img className="topbar-brand-logo" src="/resumestudio.png" alt="Resume Studio" />
        </button>
        <nav className="topbar-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            {isDashboardPage ? (
              <li aria-current="page"><span>Dashboard</span></li>
            ) : (
              <>
                <li className="topbar-breadcrumb-home">
                  <button type="button" onClick={onHome}>Dashboard</button>
                </li>
                <li className="topbar-breadcrumb-separator" aria-hidden="true">
                  <Icon name="chevronRight" size={15} />
                </li>
                <li className="topbar-breadcrumb-current" aria-current="page">
                  <span>{currentPageLabel}</span>
                </li>
              </>
            )}
          </ol>
        </nav>
      </div>
      {user && (
        <div className="topbar-user" ref={menuRef}>
          <button
            className="topbar-user-toggle"
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label={`Open menu for ${displayName}`}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
          >
            <span className="topbar-avatar"><Icon name="user" size={20} /></span>
            <span className="topbar-name">{displayName}</span>
            <span className="topbar-chevron">
              <Icon name={isMenuOpen ? 'chevronUp' : 'chevronDown'} size={16} />
            </span>
          </button>
          {isMenuOpen && (
            <nav className="user-dropdown" aria-label="User navigation" role="menu">
              {menuItems.map((item) => (
                <button
                  className="user-dropdown-item"
                  key={item.page ?? item.action}
                  type="button"
                  role="menuitem"
                  onClick={() => selectMenuItem(item)}
                >
                  <Icon name={item.icon} size={19} />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          )}
        </div>
      )}
    </header>
  )
}

export default AppHeader
