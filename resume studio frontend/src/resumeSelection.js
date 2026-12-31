export function getResumeSelectionKey(resume) {
  if (!resume || typeof resume.attachmentType !== 'string' || resume.attachmentId === null || resume.attachmentId === undefined) {
    return ''
  }

  const attachmentId = String(resume.attachmentId).trim()
  if (!attachmentId) return ''

  const normalizedId = resume.attachmentType === 'sourceHash'
    ? attachmentId.toLowerCase()
    : attachmentId
  return `${resume.attachmentType}:${normalizedId}`
}

export function isResumeSelected(selectedResumes, attachmentType, attachmentId) {
  const selectionKey = getResumeSelectionKey({ attachmentType, attachmentId })
  return Boolean(selectionKey && selectedResumes.some(
    (resume) => getResumeSelectionKey(resume) === selectionKey,
  ))
}
