import { Children, useEffect, useRef } from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useTypewriterText } from './useTypewriterText'

function remarkLinkifyPhoneNumbers() {
  return (tree) => {
    function visit(node) {
      if (!Array.isArray(node.children) || ['code', 'inlineCode', 'link', 'linkReference'].includes(node.type)) return

      node.children = node.children.flatMap((child) => {
        if (child.type !== 'text') {
          visit(child)
          return [child]
        }

        const parts = []
        const phonePattern = /\+?\d[\d\s().-]{5,}\d/g
        let lastIndex = 0

        for (const match of child.value.matchAll(phonePattern)) {
          const digits = match[0].replace(/\D/g, '')
          if (digits.length < 7 || digits.length > 15) continue

          if (match.index > lastIndex) {
            parts.push({ type: 'text', value: child.value.slice(lastIndex, match.index) })
          }

          parts.push({
            type: 'link',
            url: `tel:${match[0].trim().startsWith('+') ? '+' : ''}${digits}`,
            children: [{ type: 'text', value: match[0] }],
          })
          lastIndex = match.index + match[0].length
        }

        if (lastIndex === 0) return [child]
        if (lastIndex < child.value.length) {
          parts.push({ type: 'text', value: child.value.slice(lastIndex) })
        }
        return parts
      })
    }

    visit(tree)
  }
}

function transformMarkdownUrl(url, key) {
  if (key === 'href' && url.startsWith('mailto:')) {
    const [recipient, query = ''] = url.slice('mailto:'.length).split('?', 2)
    const params = new URLSearchParams(query)
    params.set('to', recipient)
    return `https://mail.google.com/mail/?view=cm&fs=1&${params.toString()}`
  }

  if (key === 'href' && /^tel:\+?\d+$/.test(url)) return url
  return defaultUrlTransform(url)
}

function MarkdownLink({ href, children, ...props }) {
  const opensGmail = href?.startsWith('https://mail.google.com/mail/')

  return (
    <a
      {...props}
      href={href}
      target={opensGmail ? '_blank' : undefined}
      rel={opensGmail ? 'noopener noreferrer' : undefined}
    >
      {children}
    </a>
  )
}

function MarkdownTablePoints({ children }) {
  const rows = Children.toArray(children).flatMap((section) => (
    section.type === 'tr'
      ? [section]
      : Children.toArray(section.props?.children).filter((row) => row.type === 'tr')
  ))
  const [headerRow, ...dataRows] = rows
  const headers = headerRow ? Children.toArray(headerRow.props.children) : []

  return (
    <ul className="markdown-table-points">
      {dataRows.map((row, rowIndex) => (
        <li key={rowIndex}>
          {Children.toArray(row.props.children).map((cell, cellIndex) => (
            <div className="markdown-table-field" key={cellIndex}>
              <strong>{headers[cellIndex]?.props?.children ?? `Column ${cellIndex + 1}`}:</strong>
              <span>{cell.props?.children}</span>
            </div>
          ))}
        </li>
      ))}
    </ul>
  )
}

function TypewriterMarkdown({ text, onComplete }) {
  const { visibleText, visibleCount, isTyping } = useTypewriterText(text, 4, 12)
  const contentRef = useRef(null)
  const hasCompletedRef = useRef(false)

  useEffect(() => {
    const conversation = contentRef.current?.closest('.conversation')
    if (conversation) conversation.scrollTop = conversation.scrollHeight
  }, [visibleCount])

  useEffect(() => {
    if (!isTyping && !hasCompletedRef.current) {
      hasCompletedRef.current = true
      onComplete?.()
    }
  }, [isTyping, onComplete])

  return (
    <div className="assistant-markdown" ref={contentRef}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkLinkifyPhoneNumbers]}
        urlTransform={transformMarkdownUrl}
        components={{ a: MarkdownLink, table: MarkdownTablePoints }}
      >
        {visibleText}
      </ReactMarkdown>
      {isTyping && <span className="typing-cursor" aria-hidden="true" />}
    </div>
  )
}

export default TypewriterMarkdown
