import TypewriterText from './TypewriterText'

function formatLabel(key) {
  return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function ResultValue({ value, animate }) {
  if (value === null || value === undefined) {
    return <span className="result-empty">No result provided.</span>
  }

  if (typeof value !== 'object') {
    return (
      <span className="result-text">
        {animate && typeof value === 'string' ? <TypewriterText text={value} /> : String(value)}
      </span>
    )
  }

  if (Array.isArray(value)) {
    return (
      <ul className="result-list">
        {value.map((item, index) => (
          <li key={index}><ResultValue value={item} animate={animate} /></li>
        ))}
      </ul>
    )
  }

  const entries = Object.entries(value)
  if (entries.length === 0) return <span className="result-empty">No result details.</span>

  return (
    <dl className="result-fields">
      {entries.map(([key, item]) => (
        <div className="result-field" key={key}>
          <dt>{formatLabel(key)}</dt>
          <dd><ResultValue value={item} animate={animate} /></dd>
        </div>
      ))}
    </dl>
  )
}

function BackendResult({ value, label, animate = false }) {
  return (
    <div className="backend-result">
      {label && <h3 className="backend-result-title">{formatLabel(label)}</h3>}
      <ResultValue value={value} animate={animate} />
    </div>
  )
}

export default BackendResult
