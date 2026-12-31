import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { deleteResume, downloadDescriptionResume, getUploadedResumes } from '../services/resumeApi'
import { isResumeSelected } from '../resumeSelection'
import Icon from './Icon'
import PdfFileIcon from './PdfFileIcon'

const RESUMES_PAGE_SIZE = 10

function formatCell(value) {
  if (value === null || value === undefined) return '-'
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function getCandidateId(resume) {
  const candidateIdKey = Object.keys(resume).find(
    (key) => key.replace(/[^a-z0-9]/gi, '').toLowerCase() === 'candidateid',
  )
  const candidateId = candidateIdKey ? resume[candidateIdKey] : null
  return candidateId === null || candidateId === undefined || String(candidateId).trim() === ''
    ? null
    : candidateId
}

function getSourceHash(resume) {
  const sourceHashKey = Object.keys(resume).find(
    (key) => key.replace(/[^a-z0-9]/gi, '').toLowerCase() === 'sourcehash',
  )
  const sourceHash = sourceHashKey ? resume[sourceHashKey] : null
  return sourceHash === null || sourceHash === undefined || String(sourceHash).trim() === ''
    ? null
    : String(sourceHash).trim()
}

function isResumeNameColumn(column) {
  return ['resumename', 'filename', 'originalfilename'].includes(
    column.replace(/[^a-z0-9]/gi, '').toLowerCase(),
  )
}

function getResumeName(resume) {
  const resumeNameKey = Object.keys(resume).find((key) => (
    isResumeNameColumn(key)
    && typeof resume[key] === 'string'
    && resume[key].trim()
  ))
  return resumeNameKey ? resume[resumeNameKey].trim() : 'Uploaded resume'
}

function getResumeDateTimestamp(resume, dateColumn) {
  if (!dateColumn) return NaN
  const date = resume[dateColumn]
  if (typeof date !== 'string' && typeof date !== 'number') return NaN

  const value = String(date).trim()
  const dayMonthYear = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value)
  if (dayMonthYear) {
    const [, day, month, year] = dayMonthYear
    const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day))
    const parsedDate = new Date(timestamp)
    return parsedDate.getUTCDate() === Number(day)
      && parsedDate.getUTCMonth() === Number(month) - 1
      && parsedDate.getUTCFullYear() === Number(year)
      ? timestamp
      : NaN
  }

  return Date.parse(value)
}

function UploadedResumesPage({
  canDelete = false,
  selectedResumes = [],
  onSelectResume,
  onDeselectResume,
  onRemoveResume,
}) {
  const [resumes, setResumes] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [downloadingSourceHash, setDownloadingSourceHash] = useState(null)
  const [downloadError, setDownloadError] = useState('')
  const [deletingCandidateId, setDeletingCandidateId] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [resumePendingDelete, setResumePendingDelete] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    if (!successMessage) return undefined

    const timeout = window.setTimeout(() => setSuccessMessage(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [successMessage])

  useEffect(() => {
    if (!canDelete || !resumePendingDelete || deletingCandidateId !== null) return undefined

    function handleDeleteKeyDown(event) {
      if (event.key === 'Escape') {
        setResumePendingDelete(null)
        setDeleteError('')
      }
    }

    window.addEventListener('keydown', handleDeleteKeyDown)
    return () => window.removeEventListener('keydown', handleDeleteKeyDown)
  }, [canDelete, resumePendingDelete, deletingCandidateId])

  useEffect(() => {
    if (!isSearchOpen) return undefined

    function handleSearchKeyDown(event) {
      if (event.key === 'Escape') {
        setIsSearchOpen(false)
        setSearchInput('')
        setCurrentPage(1)
      }
    }

    window.addEventListener('keydown', handleSearchKeyDown)
    return () => window.removeEventListener('keydown', handleSearchKeyDown)
  }, [isSearchOpen])

  useEffect(() => {
    let isActive = true

    getUploadedResumes()
      .then((records) => {
        if (isActive) setResumes(records)
      })
      .catch((loadError) => {
        if (isActive) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load uploaded resumes.')
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [])

  const columns = [...new Set(resumes.flatMap((resume) => Object.keys(resume)))]
    .filter((column) => column.replace(/[^a-z0-9]/gi, '').toLowerCase() !== 'sourcehash')
  const dateColumn = columns.find((column) =>
    column.replace(/[^a-z0-9]/gi, '').toLowerCase() === 'date',
  )
  const searchableColumns = columns.filter((column) => !/password|token|secret|credential/i.test(column))
  const normalizedSearch = searchInput.trim().toLocaleLowerCase()
  const filteredResumes = normalizedSearch
    ? resumes.filter((resume) => searchableColumns.some((column) =>
      formatCell(resume[column]).toLocaleLowerCase().includes(normalizedSearch),
    ))
    : resumes
  const sortedResumes = [...filteredResumes].sort((first, second) => {
    const firstDate = getResumeDateTimestamp(first, dateColumn)
    const secondDate = getResumeDateTimestamp(second, dateColumn)
    const hasFirstDate = Number.isFinite(firstDate)
    const hasSecondDate = Number.isFinite(secondDate)
    if (hasFirstDate !== hasSecondDate) return hasFirstDate ? -1 : 1
    if (hasFirstDate && firstDate !== secondDate) return secondDate - firstDate

    return String(first.name ?? '').localeCompare(String(second.name ?? ''), undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  })
  const pageCount = Math.max(1, Math.ceil(sortedResumes.length / RESUMES_PAGE_SIZE))
  const activePage = Math.min(currentPage, pageCount)
  const firstVisibleIndex = (activePage - 1) * RESUMES_PAGE_SIZE
  const visibleResumes = sortedResumes.slice(firstVisibleIndex, firstVisibleIndex + RESUMES_PAGE_SIZE)

  async function handleDownload(sourceHash) {
    if (!sourceHash) return
    setDownloadError('')
    setDownloadingSourceHash(sourceHash)
    try {
      await downloadDescriptionResume(sourceHash)
    } catch (error) {
      setDownloadError(
        error instanceof Error ? error.message : 'Could not download this resume.',
      )
    } finally {
      setDownloadingSourceHash(null)
    }
  }

  function closeDeleteDialog() {
    if (deletingCandidateId !== null) return
    setResumePendingDelete(null)
    setDeleteError('')
  }

  async function confirmDeleteResume() {
    if (!resumePendingDelete) return
    const candidateId = getCandidateId(resumePendingDelete)
    if (candidateId === null || candidateId === undefined || String(candidateId).trim() === '') {
      setDeleteError('This resume cannot be deleted because its candidate ID is missing.')
      return
    }

    setDeleteError('')
    setDeletingCandidateId(candidateId)
    try {
      await deleteResume(candidateId)
      const sourceHash = getSourceHash(resumePendingDelete)
      if (sourceHash) {
        onRemoveResume?.({ attachmentType: 'sourceHash', attachmentId: sourceHash })
      }
      onRemoveResume?.({ attachmentType: 'candidateId', attachmentId: candidateId })
      setResumes((current) => current.filter(
        (resume) => String(getCandidateId(resume)) !== String(candidateId),
      ))
      setResumePendingDelete(null)
      setSuccessMessage('Resume deleted successfully.')
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Resume deletion failed. Please try again.')
    } finally {
      setDeletingCandidateId(null)
    }
  }

  function closeSearch() {
    setIsSearchOpen(false)
    setSearchInput('')
    setCurrentPage(1)
  }

  return (
    <section className="subpage uploaded-resumes-page">
      <div className="members-page-heading uploaded-resumes-heading">
        <div className="uploaded-resumes-title">
          <h1 className="subpage-heading"><Icon name="table" size={28} /> Uploaded Resumes</h1>
          {!isLoading && !error && resumes.length > 0 && (
            <div className={`users-search${isSearchOpen ? ' is-open' : ''}`} role="search">
              {isSearchOpen ? (
                <>
                  <label className="visually-hidden" htmlFor="uploaded-resumes-search">Search uploaded resumes</label>
                  <div className="users-search-field">
                    <Icon name="search" size={18} />
                    <input
                      autoFocus
                      id="uploaded-resumes-search"
                      type="search"
                      value={searchInput}
                      onChange={(event) => {
                        setSearchInput(event.target.value)
                        setCurrentPage(1)
                      }}
                      placeholder="Search resumes..."
                      autoComplete="off"
                    />
                    <button
                      className="users-search-close"
                      type="button"
                      onClick={closeSearch}
                      aria-label="Close resume search"
                      title="Close search"
                    >
                      <Icon name="close" size={17} />
                    </button>
                  </div>
                </>
              ) : (
                <button
                  className="users-search-toggle"
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  aria-label="Search uploaded resumes"
                  aria-expanded="false"
                  title="Search uploaded resumes"
                >
                  <Icon name="search" size={20} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {downloadError && <p className="feedback-message feedback-error" role="alert">{downloadError}</p>}
      {isLoading && <p className="records-message" role="status">Loading resumes...</p>}
      {error && <p className="feedback-message feedback-error" role="alert">{error}</p>}
      {!isLoading && !error && resumes.length === 0 && (
        <p className="records-message">No uploaded resumes found.</p>
      )}
      {!isLoading && !error && resumes.length > 0 && filteredResumes.length === 0 && (
        <p className="records-message">No resumes match your search.</p>
      )}
      {!isLoading && !error && filteredResumes.length > 0 && (
        <>
          <div
            className="records-table-container search-results-table-container"
            key={`${normalizedSearch}-${activePage}`}
          >
            <table className="records-table uploaded-resumes-table">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th
                      scope="col"
                      key={column}
                      className={column === dateColumn ? 'uploaded-resumes-date-cell' : undefined}
                    >
                      {column}
                    </th>
                  ))}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleResumes.map((resume, index) => {
                  const candidateId = getCandidateId(resume)
                  const sourceHash = getSourceHash(resume)
                  const isSelected = isResumeSelected(selectedResumes, 'sourceHash', sourceHash)
                  const isDownloading = sourceHash !== null && downloadingSourceHash === sourceHash
                  const isDeleting = candidateId !== null && deletingCandidateId === candidateId

                  return (
                    <tr
                      key={resume.id ?? resume.resume_id ?? index}
                      className={isSelected ? 'is-selected' : undefined}
                      style={{ animationDelay: `${index * 35}ms` }}
                    >
                      {columns.map((column) => (
                        <td
                          key={column}
                          className={column === dateColumn ? 'uploaded-resumes-date-cell' : undefined}
                        >
                          {isResumeNameColumn(column) ? (
                            <span className="uploaded-resume-name">
                              <PdfFileIcon size={10} className="pdf-file-icon--tiny" />
                              <span>{formatCell(resume[column])}</span>
                            </span>
                          ) : formatCell(resume[column])}
                        </td>
                      ))}
                      <td>
                        <div className="resume-row-actions">
                          <button
                            className="resume-download-icon-button"
                            type="button"
                            onClick={() => handleDownload(sourceHash)}
                            disabled={sourceHash === null || downloadingSourceHash !== null || deletingCandidateId !== null}
                            aria-busy={isDownloading}
                            aria-label={`Download ${getResumeName(resume)}`}
                            title="Download resume"
                          >
                            {isDownloading
                              ? <span className="spinner" />
                              : <Icon name="download" size={18} />}
                          </button>
                          <button
                            className={`resume-select-icon-button${isSelected ? ' is-selected' : ''}`}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => {
                              const selection = {
                                resumeName: getResumeName(resume),
                                attachmentType: 'sourceHash',
                                attachmentId: sourceHash,
                              }
                              if (isSelected) onDeselectResume?.(selection)
                              else onSelectResume?.(selection)
                            }}
                            disabled={sourceHash === null || (isSelected ? !onDeselectResume : !onSelectResume)}
                            aria-label={`${isSelected ? 'Remove selected' : 'Select'} ${getResumeName(resume)}`}
                            title={isSelected
                              ? 'Remove selected resume'
                              : 'Select resume'}
                          >
                            <Icon name={isSelected ? 'close' : 'plus'} size={18} />
                          </button>
                          {canDelete && (
                            <button
                              className="member-delete-icon-button"
                              type="button"
                              onClick={() => {
                                setDeleteError('')
                                setResumePendingDelete(resume)
                              }}
                              disabled={candidateId === null || candidateId === undefined || deletingCandidateId !== null || downloadingSourceHash !== null}
                              aria-busy={isDeleting}
                              aria-label={`Delete resume for candidate ${candidateId ?? 'unknown'}`}
                              title="Delete resume"
                            >
                              {isDeleting
                                ? <span className="spinner" />
                                : <Icon name="trash" size={18} />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="records-pagination">
            <p className="records-pagination-summary">
              Showing <strong>{firstVisibleIndex + 1}-{Math.min(firstVisibleIndex + RESUMES_PAGE_SIZE, filteredResumes.length)}</strong> of <strong>{filteredResumes.length}</strong> resumes
            </p>
            <div className="records-pagination-controls">
              <button
                className="records-page-button"
                type="button"
                onClick={() => setCurrentPage(activePage - 1)}
                disabled={activePage === 1}
                aria-label="Previous resumes page"
              >
                <Icon name="chevronLeft" size={19} />
              </button>
              <span className="records-page-status">Page <strong>{activePage}</strong> of {pageCount}</span>
              <button
                className="records-page-button"
                type="button"
                onClick={() => setCurrentPage(activePage + 1)}
                disabled={activePage === pageCount}
                aria-label="Next resumes page"
              >
                <Icon name="chevronRight" size={19} />
              </button>
            </div>
          </div>
        </>
      )}
      {canDelete && resumePendingDelete && createPortal(
        <div
          className="member-modal-backdrop"
          onMouseDown={(event) => {
            if (deletingCandidateId === null && event.target === event.currentTarget) closeDeleteDialog()
          }}
        >
          <section
            className="member-modal member-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-resume-title"
            aria-describedby="delete-resume-description"
          >
            <div className="member-modal-heading">
              <div>
                <h2 id="delete-resume-title">Delete resume?</h2>
                <p id="delete-resume-description" className="member-modal-description">
                  Are you sure you want to delete the resume for candidate{' '}
                  <strong>{getCandidateId(resumePendingDelete)}</strong>? This action cannot be undone.
                </p>
              </div>
            </div>
            {deleteError && <p className="feedback-message feedback-error" role="alert">{deleteError}</p>}
            <div className="member-form-actions">
              <button
                className="outline-button"
                type="button"
                onClick={closeDeleteDialog}
                disabled={deletingCandidateId !== null}
                autoFocus
              >
                No
              </button>
              <button
                className="primary-button member-confirm-delete"
                type="button"
                onClick={confirmDeleteResume}
                disabled={deletingCandidateId !== null}
                aria-busy={deletingCandidateId !== null}
              >
                {deletingCandidateId !== null
                  ? <><span className="spinner" /> Deleting...</>
                  : 'Yes'}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      {canDelete && successMessage && createPortal(
        <div className="user-action-toast" role="status" aria-live="polite">
          <Icon name="check" size={18} />
          <span>{successMessage}</span>
          <button type="button" onClick={() => setSuccessMessage('')} aria-label="Dismiss notification">
            <Icon name="close" size={16} />
          </button>
        </div>,
        document.body,
      )}
    </section>
  )
}

export default UploadedResumesPage
