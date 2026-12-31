import { useState } from 'react'
import { downloadDescriptionResume, downloadResume } from '../services/resumeApi'
import Icon from './Icon'
import PdfFileIcon from './PdfFileIcon'
import { getResumeSelectionKey } from '../resumeSelection'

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

const INTERVIEW_KIT_TABS = [
  { id: 'questions', label: 'Questions' },
  { id: 'resume-summary', label: 'Resume summary' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'jd-fit', label: 'JD fit' },
]

function InterviewKitPage({
  selectedResumes = [],
  isLoading = false,
  loadError = '',
  onDeselectResume,
}) {
  const [downloadingResumeKey, setDownloadingResumeKey] = useState('')
  const [removingResumeKey, setRemovingResumeKey] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const [activeResumeKey, setActiveResumeKey] = useState('')
  const [activeDetailTab, setActiveDetailTab] = useState('questions')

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

  async function handleRemoveResume(resume, resumeKey) {
    if (!onDeselectResume || removingResumeKey) return
    setRemovingResumeKey(resumeKey)
    try {
      await onDeselectResume(resume)
    } finally {
      setRemovingResumeKey('')
    }
  }

  const activeResume = selectedResumes.find(
    (resume) => getResumeSelectionKey(resume) === activeResumeKey,
  ) ?? selectedResumes[0] ?? null
  const activeResumeSelectionKey = activeResume ? getResumeSelectionKey(activeResume) : ''
  const activeCandidateName = activeResume
    ? activeResume.candidateName || activeResume.resumeName
    : ''
  const activeTab = INTERVIEW_KIT_TABS.find((tab) => tab.id === activeDetailTab)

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
          {isLoading && <p className="interview-kit-empty-state" role="status">Loading saved resumes...</p>}
          {selectedResumes.length > 0 ? (
            <div className="interview-kit-candidate-list" role="list" aria-label="Selected candidates">
              {selectedResumes.map((resume, index) => {
                const resumeKey = `${resume.attachmentType}:${resume.attachmentId}`
                const selectionKey = getResumeSelectionKey(resume)
                const candidateName = resume.candidateName || resume.resumeName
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
                          title={resume.jobTitle || 'Job title unavailable'}
                        >
                          {resume.jobTitle || 'Job title unavailable'}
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
                        onClick={() => handleRemoveResume(resume, resumeKey)}
                        disabled={!onDeselectResume || Boolean(removingResumeKey)}
                        aria-busy={removingResumeKey === resumeKey}
                        aria-label={`Remove ${resume.resumeName} from selected candidates`}
                        title="Remove selected resume"
                      >
                        {removingResumeKey === resumeKey
                          ? <span className="spinner" />
                          : <Icon name="close" size={14} />}
                      </button>
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            !isLoading && <p className="interview-kit-empty-state">No saved resumes yet</p>
          )}
          {downloadError && <p className="interview-kit-download-error" role="alert">{downloadError}</p>}
          {loadError && <p className="interview-kit-download-error" role="alert">{loadError}</p>}
        </aside>

        <section className="interview-kit-detail-panel" aria-label="Candidate interview kit">
          {activeResume ? (
            <>
              <h2 className="interview-kit-detail-title">{activeCandidateName}</h2>
              <div className="interview-kit-detail-tabs" role="tablist" aria-label="Interview kit sections">
                {INTERVIEW_KIT_TABS.map((tab) => (
                  <button
                    className={`interview-kit-detail-tab${activeDetailTab === tab.id ? ' is-active' : ''}`}
                    type="button"
                    role="tab"
                    id={`interview-kit-tab-${tab.id}`}
                    aria-selected={activeDetailTab === tab.id}
                    aria-controls="interview-kit-tab-panel"
                    key={tab.id}
                    onClick={() => setActiveDetailTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div
                className="interview-kit-tab-panel"
                id="interview-kit-tab-panel"
                role="tabpanel"
                aria-labelledby={`interview-kit-tab-${activeDetailTab}`}
              >
                {activeDetailTab === 'resume-summary' ? (
                  <div className="interview-kit-summary-grid">
                    <div className="interview-kit-summary-item">
                      <span>Candidate</span>
                      <strong>{activeCandidateName}</strong>
                    </div>
                    <div className="interview-kit-summary-item">
                      <span>Job title</span>
                      <strong>{activeResume.jobTitle || 'Job title unavailable'}</strong>
                    </div>
                    <div className="interview-kit-summary-item">
                      <span>Resume file</span>
                      <strong className="interview-kit-summary-filename">
                        <PdfFileIcon size={18} />
                        <span title={activeResume.resumeName}>{activeResume.resumeName}</span>
                      </strong>
                    </div>
                  </div>
                ) : (
                  <div className="interview-kit-tab-empty">
                    <Icon name="chat" size={22} />
                    <p>
                      {activeTab.label} will appear here once the interview kit data is available.
                    </p>
                  </div>
                )}
              </div>
              <div className="interview-kit-detail-actions">
                <button className="interview-kit-outline-button" type="button" disabled>Regenerate</button>
                <button className="interview-kit-outline-button" type="button" disabled>Add my own</button>
                <button className="interview-kit-primary-button" type="button" disabled>
                  Schedule interview
                </button>
              </div>
            </>
          ) : (
            <div className="interview-kit-detail-empty">
              {isLoading
                ? 'Loading saved candidates...'
                : 'Saved candidates will appear here once a resume is selected.'}
            </div>
          )}
        </section>
      </div>
    </section>
  )
}

export default InterviewKitPage
