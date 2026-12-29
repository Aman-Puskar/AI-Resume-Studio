import { useState } from 'react'
import Icon from './Icon'

const SHOWCASE_FEATURES = [
  {
    icon: 'upload',
    title: 'Bulk resume uploads',
    text: 'Add PDF and track every record as it is processed.',
  },
  {
    icon: 'chat',
    title: 'Ask in plain language',
    text: 'Chat with your resume data by typing or speaking your question.',
  },
  {
    icon: 'shield',
    title: 'Role-based access',
    text: 'Admins and users each get a dashboard scoped to their role.',
  },
]

function LoginPage({ onLogin, isLoading, message, onClearMessage }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    await onLogin(email.trim(), password)
  }

  function updateEmail(event) {
    setEmail(event.target.value)
    onClearMessage()
  }

  function updatePassword(event) {
    setPassword(event.target.value)
    onClearMessage()
  }

  return (
    <section className="login-page">
      <div className="login-backdrop" aria-hidden="true">
        <span className="blob blob-navy" />
        <span className="blob blob-orange" />
      </div>
      <div className="login-shell">
        <div className="login-showcase">
          <h2 className="showcase-title">
            Turn resumes into <span className="text-orange">clear insights</span> in seconds
          </h2>
          <p className="showcase-text">
            Upload, search and chat with candidate resumes from one secure workspace built for your team.
          </p>
          <ul className="showcase-features">
            {SHOWCASE_FEATURES.map((feature, index) => (
              <li key={feature.title} className="showcase-feature" style={{ '--delay': `${150 + index * 120}ms` }}>
                <span className="showcase-feature-icon"><Icon name={feature.icon} size={22} /></span>
                <span>
                  <strong>{feature.title}</strong>
                  <small>{feature.text}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>

      <div className="login-card">
        <img className="login-logo" src="/resumestudio.png" alt="Resume Studio" />
        <p className="login-eyebrow"><Icon name="shield" size={15} /> Secure workspace</p>
        <h1>Welcome back</h1>
        <p className="login-description">Sign in to continue to your workspace.</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="login-email">Email</label>
          <div className="input-wrap">
            <span className="input-icon"><Icon name="email" size={19} /></span>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={updateEmail}
              required
              disabled={isLoading}
            />
          </div>

          <label htmlFor="login-password">Password</label>
          <div className="input-wrap">
            <span className="input-icon"><Icon name="lock" size={19} /></span>
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={updatePassword}
              required
              disabled={isLoading}
            />
            <button
              className="icon-button input-toggle"
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
            </button>
          </div>

          {message && (
            <p className="feedback-message feedback-error" role="alert">
              <Icon name="warning" size={18} /> {message}
            </p>
          )}

          <button className="primary-button submit-button" type="submit" disabled={isLoading}>
            {isLoading ? <><span className="spinner" /> Signing in...</> : <>Login <Icon name="arrow" size={18} /></>}
          </button>
        </form>
      </div>
      </div>
    </section>
  )
}

export default LoginPage
