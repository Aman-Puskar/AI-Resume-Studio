import { useEffect, useState } from 'react'
import { downloadDescriptionResume, downloadResume, getUploadedResumes } from '../services/resumeApi'
import Icon from './Icon'
import PdfFileIcon from './PdfFileIcon'
import { getResumeSelectionKey } from '../resumeSelection'

function getResumeField(resume, normalizedFieldName) {
  const fieldKey = Object.keys(resume).find(
    (key) => key.replace(/[^a-z0-9]/gi, '').toLowerCase() === normalizedFieldName,
  )
  return fieldKey ? resume[fieldKey] : null
}

function getCandidateInitials(name) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  return initials || 'R'
}

function InterviewKitPage({ selectedResumes = [], onRemoveResume }) {
  const [downloadingResumeKey, setDownloadingResumeKey] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const [resumeDetailsByKey, setResumeDetailsByKey] = useState(null)
  const [metadataError, setMetadataError] = useState('')
  const [activeResumeKey, setActiveResumeKey] = useState('')

  useEffect(() => {
    let isActive = true

    getUploadedResumes()
      .then((records) => {
        if (!isActive) return

        const resumeDetails = {}
        records.forEach((record) => {
          const sourceHash = getResumeField(record, 'sourcehash')
          const candidateName = getResumeField(record, 'candidatename')
          const jobTitle = getResumeField(record, 'jobtitle')
          const resumeKey = getResumeSelectionKey({
            attachmentType: 'sourceHash',
            attachmentId: sourceHash,
          })
          if (resumeKey) {
            resumeDetails[resumeKey] = {
              candidateName: typeof candidateName === 'string' ? candidateName.trim() : '',
              jobTitle: typeof jobTitle === 'string' ? jobTitle.trim() : '',
            }
          }
        })
        setResumeDetailsByKey(resumeDetails)
      })
      .catch((error) => {
        if (isActive) {
          setMetadataError(
            error instanceof Error ? error.message : 'Could not load resume details.',
          )
        }
      })

    return () => {
      isActive = false
    }
  }, [])

  async function handleDownloadResume(resume, resumeKey) {
    if (downloadingResumeKey) return

    setDownloadingResumeKey(resumeKey)
    setDownloadError('')
    try {
      if (resume.attachmentType === 'candidateId') {
        await downloadResume(resume.attachmentId)
      } else if (resume.attachmentType === 'sourceHash') {
        await downloadDescriptionResume(resume.attachmentId)
      } else {
        throw new Error('This resume cannot be downloaded.')
      }
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Could not download resume.')
    } finally {
      setDownloadingResumeKey('')
    }
  }

  const activeResume = selectedResumes.find(
    (resume) => getResumeSelectionKey(resume) === activeResumeKey,
  ) ?? selectedResumes[0] ?? null
  const activeResumeDetails = activeResume
    ? resumeDetailsByKey?.[getResumeSelectionKey(activeResume)]
    : null
  const activeResumeSelectionKey = activeResume ? getResumeSelectionKey(activeResume) : ''

  return (
    <section className="subpage interview-kit-page">
      <header className="interview-kit-page-header">
        <h1 className="interview-kit-title">
          <Icon name="chat" size={26} />
          Interview Kit
        </h1>
        <div className="interview-kit-header-actions" aria-label="Interview kit actions">
          <button className="interview-kit-outline-button" type="button" disabled>Email kit</button>
          <button className="interview-kit-outline-button" type="button" disabled>Download PDF</button>
        </div>
      </header>

      <div className="interview-kit-workspace">
        <aside className="interview-kit-candidates-panel" aria-labelledby="interview-kit-candidates-heading">
          <h2 id="interview-kit-candidates-heading">Candidates ({selectedResumes.length})</h2>
          {selectedResumes.length > 0 ? (
            <div className="interview-kit-candidate-list" role="list" aria-label="Selected candidates">
              {selectedResumes.map((resume, index) => {
                const resumeKey = `${resume.attachmentType}:${resume.attachmentId}`
                const selectionKey = getResumeSelectionKey(resume)
                const details = resumeDetailsByKey?.[selectionKey]
                const candidateName = details?.candidateName || resume.resumeName
                const isActive = selectionKey === activeResumeSelectionKey
                const isDownloading = downloadingResumeKey === resumeKey

                return (
                  <div
                    className={`interview-kit-candidate-entry${isActive ? ' is-active' : ''}`}
                    role="listitem"
                    key={resumeKey}
                    style={{ animationDelay: `${100 + index * 45}ms` }}
                  >
                    <button
                      className="interview-kit-candidate-select"
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActiveResumeKey(selectionKey)}
                    >
                      <span className="interview-kit-candidate-avatar" aria-hidden="true">
                        {getCandidateInitials(candidateName)}
                      </span>
                      <span className="interview-kit-candidate-info">
                        <span className="interview-kit-candidate-name" title={candidateName}>
                          {candidateName}
                        </span>
                        <span
                          className="interview-kit-candidate-subtitle"
                          title={details?.jobTitle || 'Job title unavailable'}
                        >
                          {details?.jobTitle || 'Job title unavailable'}
                        </span>
                        <span className="interview-kit-candidate-resume-file">
                          <PdfFileIcon size={10} className="pdf-file-icon--tiny" />
                          <span title={resume.resumeName}>{resume.resumeName}</span>
                        </span>
                      </span>
                    </button>
                    <span className="interview-kit-selected-actions">
                      <button
                        className="interview-kit-selected-action"
                        type="button"
                        onClick={() => handleDownloadResume(resume, resumeKey)}
                        disabled={Boolean(downloadingResumeKey)}
                        aria-busy={isDownloading}
                        aria-label={`Download ${resume.resumeName}`}
                        title={`Download ${resume.resumeName}`}
                      >
                        {isDownloading ? <span className="spinner" /> : <Icon name="download" size={14} />}
                      </button>
                      <button
                        className="interview-kit-selected-action interview-kit-remove-action"
                        type="button"
                        onClick={() => onRemoveResume(resume)}
                        aria-label={`Remove ${resume.resumeName} from selected candidates`}
                        title="Remove selected resume"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="interview-kit-empty-state">No records</p>
          )}
          {metadataError && <p className="interview-kit-download-error" role="alert">{metadataError}</p>}
          {downloadError && <p className="interview-kit-download-error" role="alert">{downloadError}</p>}
        </aside>

        <section className="interview-kit-detail-panel" aria-label="Candidate interview kit">
          {activeResume ? (
            <>
              <header className="interview-kit-detail-header">
                <div>
                  <h2>{activeResumeDetails?.candidateName || activeResume.resumeName}</h2>
                  <p>
                    {activeResumeDetails?.jobTitle || 'Job title unavailable'}
                    <span aria-hidden="true"> · </span>
                    {activeResume.resumeName}
                  </p>
                </div>
              </header>
              <div className="interview-kit-tabs" role="tablist" aria-label="Interview kit sections">
                <button className="is-active" type="button" role="tab" aria-selected="true" disabled>
                  Questions
                </button>
                <button type="button" role="tab" aria-selected="false" disabled>Resume summary</button>
                <button type="button" role="tab" aria-selected="false" disabled>Scorecard</button>
                <button type="button" role="tab" aria-selected="false" disabled>JD fit</button>
              </div>
              <div className="interview-kit-question-list">
                <article className="interview-kit-question-card">
                  <span>Technical</span>
                  <p>Walk me through a project you owned end to end.</p>
                </article>
                <article className="interview-kit-question-card">
                  <span>Problem solving</span>
                  <p>Describe a hard bug or blocker and how you cleared it.</p>
                </article>
                <article className="interview-kit-question-card">
                  <span>Teamwork</span>
                  <p>Tell me about a disagreement and how it was resolved.</p>
                </article>
                <article className="interview-kit-question-card">
                  <span>Motivation</span>
                  <p>Why this role, and why now?</p>
                </article>
              </div>
              <div className="interview-kit-question-actions">
                <button className="interview-kit-outline-button" type="button" disabled>Regenerate</button>
                <button className="interview-kit-outline-button" type="button" disabled>Add my own</button>
                <button className="interview-kit-primary-button" type="button" disabled>
                  Schedule interview
                </button>
              </div>
            </>
          ) : (
            <div className="interview-kit-detail-empty">
              Select a resume from Resume Search, JD Match, or Uploaded Resumes to get started.
            </div>
          )}
        </section>
      </div>
    </section>
  )
}

export default InterviewKitPage
