import { useEffect, useState } from 'react'
import {
  downloadDescriptionResume,
  downloadResume,
} from '../services/resumeApi'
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
  { id: 'resume-summary', label: 'Resume summary' },
  { id: 'questions', label: 'Questions' },
]

function InterviewKitPage({
  selectedResumes = [],
  profileSummaryCache = {},
  profileSummaryCacheEpoch = 0,
  loadCandidateProfileSummary,
  isLoading = false,
  loadError = '',
  onDeselectResume,
}) {
  const [downloadingResumeKey, setDownloadingResumeKey] = useState('')
  const [removingResumeKey, setRemovingResumeKey] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const [activeResumeKey, setActiveResumeKey] = useState('')
  const [activeDetailTab, setActiveDetailTab] = useState('resume-summary')
  const [profileSummaryLoadingHash, setProfileSummaryLoadingHash] = useState('')
  const [profileSummaryError, setProfileSummaryError] = useState(null)
  const [profileSummaryRefresh, setProfileSummaryRefresh] = useState(0)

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
  const activeSourceHash = activeResume?.attachmentType === 'sourceHash'
    ? String(activeResume.attachmentId ?? '').trim()
    : ''
  const activeProfileSummary = activeSourceHash
    ? profileSummaryCache[activeSourceHash] ?? null
    : null
  const isProfileSummaryLoading = Boolean(
    activeSourceHash
    && activeDetailTab === 'resume-summary'
    && profileSummaryError?.sourceHash !== activeSourceHash
    && (
      profileSummaryLoadingHash === activeSourceHash
      || !activeProfileSummary
    ),
  )
  const activeTab = INTERVIEW_KIT_TABS.find((tab) => tab.id === activeDetailTab)

  useEffect(() => {
    if (activeDetailTab !== 'resume-summary' || !activeSourceHash || activeProfileSummary) {
      return undefined
    }

    let isActive = true
    loadCandidateProfileSummary(activeSourceHash, profileSummaryCacheEpoch)
      .then(() => {
        if (isActive) setProfileSummaryError(null)
      })
      .catch((error) => {
        if (isActive) {
          setProfileSummaryError({
            sourceHash: activeSourceHash,
            message: error instanceof Error ? error.message : 'Could not load the candidate profile summary.',
          })
        }
      })
      .finally(() => {
        if (isActive) {
          setProfileSummaryLoadingHash((current) =>
            current === activeSourceHash ? '' : current,
          )
        }
      })

    return () => {
      isActive = false
    }
  }, [
    activeDetailTab,
    activeSourceHash,
    activeProfileSummary,
    loadCandidateProfileSummary,
    profileSummaryCacheEpoch,
    profileSummaryRefresh,
  ])

  function requestProfileSummary(resume) {
    const sourceHash = resume?.attachmentType === 'sourceHash'
      ? String(resume.attachmentId ?? '').trim()
      : ''
    if (!sourceHash) {
      setProfileSummaryLoadingHash('')
      setProfileSummaryError({
        sourceHash: '',
        message: 'A source hash is unavailable for this candidate.',
      })
      return
    }
    if (profileSummaryCache[sourceHash]) return

    setProfileSummaryLoadingHash(sourceHash)
    setProfileSummaryError(null)
    setProfileSummaryRefresh((current) => current + 1)
  }

  function handleCandidateSelect(resume, selectionKey) {
    setActiveResumeKey(selectionKey)
    if (activeDetailTab === 'resume-summary') requestProfileSummary(resume)
  }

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
                      onClick={() => handleCandidateSelect(resume, selectionKey)}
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
                    onClick={() => {
                      setActiveDetailTab(tab.id)
                      if (tab.id === 'resume-summary') requestProfileSummary(activeResume)
                      else setProfileSummaryLoadingHash('')
                    }}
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
                      <span>Candidate profile summary</span>
                      <strong
                        role={profileSummaryError?.sourceHash === activeSourceHash ? 'alert' : undefined}
                        aria-busy={isProfileSummaryLoading}
                      >
                        {isProfileSummaryLoading
                          ? 'Loading profile summary...'
                          : profileSummaryError?.sourceHash === activeSourceHash
                            ? profileSummaryError.message
                            : activeProfileSummary
                                ? activeProfileSummary.profileSummary || 'No profile summary is available for this candidate.'
                              : 'Profile summary has not been loaded.'}
                      </strong>
                    </div>
                    <div className="interview-kit-summary-item">
                      <span>Skills</span>
                      {isProfileSummaryLoading ? (
                        <p className="interview-kit-profile-skills-message">Loading skills...</p>
                      ) : profileSummaryError?.sourceHash === activeSourceHash ? (
                        <p className="interview-kit-profile-skills-message">Skills could not be loaded.</p>
                      ) : activeProfileSummary && activeProfileSummary.skills.length > 0 ? (
                        <ul className="interview-kit-profile-skills">
                          {activeProfileSummary.skills.map((skill, index) => (
                            <li key={`${skill}-${index}`}>{skill}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="interview-kit-profile-skills-message">
                          {activeProfileSummary
                            ? 'No skills listed.'
                            : 'Skills have not been loaded.'}
                        </p>
                      )}
                    </div>
                    <div className="interview-kit-summary-item">
                      <span>Experience</span>
                      {isProfileSummaryLoading ? (
                        <p className="interview-kit-profile-skills-message">Loading experience...</p>
                      ) : profileSummaryError?.sourceHash === activeSourceHash ? (
                        <p className="interview-kit-profile-skills-message">Experience could not be loaded.</p>
                      ) : activeProfileSummary && activeProfileSummary.experience.length > 0 ? (
                        <div className="interview-kit-experience-table-wrap">
                          <table className="interview-kit-experience-table">
                            <thead>
                              <tr>
                                <th scope="col">Company</th>
                                <th scope="col">Job title</th>
                                <th scope="col">Start date</th>
                                <th scope="col">End date</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activeProfileSummary.experience.map((experience, index) => (
                                <tr key={`${experience.company}-${experience.job_title}-${index}`}>
                                  <td>{experience.company?.trim() || '-'}</td>
                                  <td>{experience.job_title?.trim() || '-'}</td>
                                  <td>{experience.start_date?.trim() || '-'}</td>
                                  <td>{experience.end_date?.trim() || '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="interview-kit-profile-skills-message">
                          {activeProfileSummary ? 'No experience.' : 'Experience has not been loaded.'}
                        </p>
                      )}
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
