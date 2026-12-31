import Icon from './Icon'

function PdfFileIcon({ size = 20, className = '' }) {
  const classes = ['pdf-file-icon', className].filter(Boolean).join(' ')

  return (
    <span className={classes} aria-hidden="true">
      <Icon name="pdf" size={size} />
      <span>PDF</span>
    </span>
  )
}

export default PdfFileIcon
