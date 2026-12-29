import { useRef, useState } from 'react'
import { uploadResume } from '../services/resumeApi'
import { isPdfFile } from '../services/resumeFileTypes'
import FileDropzone from './FileDropzone'
import Icon from './Icon'

function getFileKey(file) {
  return `${file.name}-${file.size}-${file.lastModified}`
}

function isDuplicateResume(output) {
  const responseText = typeof output === 'string' ? output : JSON.stringify(output)
  return /\bduplicate\b|\balready\s+(?:exists?|present|uploaded)\b|\balready\s+in\s+(?:the\s+)?(?:sql\s+)?database\b/i.test(responseText)
}

function UploadPage() {
  const [files, setFiles] = useState([])
  const [isUploading, setIsUploading] = useState(false)
  const [uploadResults, setUploadResults] = useState([])
  const [uploadError, setUploadError] = useState('')
  const [uploadedFileKeys, setUploadedFileKeys] = useState(() => new Set())
  const uploadLockRef = useRef(false)
  const cancelledFileKeysRef = useRef(new Set())
  const uploadControllersRef = useRef(new Map())
  const fileInputRef = useRef(null)
  const pendingFiles = files.filter((file) => !uploadedFileKeys.has(getFileKey(file)))

  function selectFiles(selectedFiles) {
    setUploadError('')
    const knownFiles = new Set(files.map(getFileKey))
    const acceptedFiles = []
    let hasInvalidFile = false

    for (const file of selectedFiles) {
      if (!isPdfFile(file)) {
        hasInvalidFile = true
        continue
      }

      const key = getFileKey(file)
      if (!knownFiles.has(key)) {
        knownFiles.add(key)
        cancelledFileKeysRef.current.delete(key)
        acceptedFiles.push(file)
      }
    }

    if (acceptedFiles.length) {
      setFiles((current) => [...current, ...acceptedFiles])
      setUploadResults((current) => [
        ...current,
        ...acceptedFiles.map((file) => ({ file, status: 'queued', result: null, error: '' })),
      ])
    }
    if (hasInvalidFile) setUploadError('PDF files only.')
  }

  function handleFileChange(event) {
    selectFiles(Array.from(event.target.files ?? []))
    event.target.value = ''
  }

  function removeFile(removedFile) {
    const fileKey = getFileKey(removedFile)
    cancelledFileKeysRef.current.add(fileKey)
    uploadControllersRef.current.get(fileKey)?.abort()
    setFiles((current) => current.filter((file) => file !== removedFile))
    setUploadResults((current) => current.filter((result) => result.file !== removedFile))
    setUploadedFileKeys((current) => {
      const next = new Set(current)
      next.delete(getFileKey(removedFile))
      return next
    })
    setUploadError('')
  }

  function updateUploadResult(file, updates) {
    setUploadResults((current) =>
      current.map((result) => result.file === file ? { ...result, ...updates } : result),
    )
  }

  async function uploadFile(file) {
    const fileKey = getFileKey(file)
    const controller = new AbortController()
    uploadControllersRef.current.set(fileKey, controller)
    let output = ''
    let outputKey = null

    try {
      updateUploadResult(file, { status: 'uploading' })
      const { response } = await uploadResume(file, (value, options = {}) => {
        output = options.replace || typeof value !== 'string'
          ? value
          : typeof output === 'string'
            ? output + value
            : `${JSON.stringify(output)}${value}`
        outputKey = options.key ?? outputKey
        updateUploadResult(file, { result: { key: outputKey, value: output } })
      }, { signal: controller.signal })

      if (controller.signal.aborted) return

      if (isDuplicateResume(output)) {
        setUploadedFileKeys((current) => new Set(current).add(getFileKey(file)))
        updateUploadResult(file, {
          status: 'duplicate',
          result: { key: outputKey, value: output },
        })
        return
      }
      if (!response.ok) {
        updateUploadResult(file, {
          status: 'failed',
          error: `Upload failed (${response.status}).`,
        })
        return
      }
      if (!String(output).trim()) output = 'Uploaded.'
      setUploadedFileKeys((current) => new Set(current).add(getFileKey(file)))
      updateUploadResult(file, {
        status: 'complete',
        result: { key: outputKey, value: output },
      })
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') return
      updateUploadResult(file, {
        status: 'failed',
        error: error instanceof Error ? error.message : 'Could not connect to the upload service.',
      })
    } finally {
      if (uploadControllersRef.current.get(fileKey) === controller) {
        uploadControllersRef.current.delete(fileKey)
      }
    }
  }

  async function handleUpload(event) {
    event.preventDefault()
    if (!pendingFiles.length || uploadLockRef.current) return

    uploadLockRef.current = true
    setIsUploading(true)
    setUploadError('')
    setUploadResults((current) => current.map((result) =>
      pendingFiles.includes(result.file)
        ? { ...result, status: 'queued', result: null, error: '' }
        : result,
    ))
    try {
      for (const file of pendingFiles) {
        if (cancelledFileKeysRef.current.has(getFileKey(file))) continue
        updateUploadResult(file, { status: 'uploading' })
        await uploadFile(file)
      }
    } finally {
      uploadLockRef.current = false
      setIsUploading(false)
    }
  }

  return (
    <section className="subpage upload-page">
      <div className="subpage-heading upload-heading">
        <h1><Icon name="upload" size={28} /> Upload Resume</h1>
      </div>

      <form className="upload-panel" onSubmit={handleUpload}>
        <input
          ref={fileInputRef}
          className="visually-hidden"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          disabled={isUploading}
          onChange={handleFileChange}
        />
        <div className={`upload-workspace${files.length ? ' has-files' : ''}`}>
          {files.length === 0 ? (
            <FileDropzone
              files={files}
              onFilesSelect={selectFiles}
              onBrowseFiles={() => fileInputRef.current?.click()}
              disabled={isUploading}
            />
          ) : (
            <FileDropzone
              files={files}
              uploadResults={uploadResults}
              onFilesSelect={selectFiles}
              onBrowseFiles={() => fileInputRef.current?.click()}
              onRemoveFile={removeFile}
              disabled={isUploading}
            />
          )}
        </div>
        {uploadError && <p className="feedback-message feedback-error" role="alert">{uploadError}</p>}
        <div className={`upload-actions${files.length > 0 ? ' has-files' : ''}`}>
          {files.length > 0 && (
            <button
              className="browse-button add-files-button upload-action-button"
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              Add files
            </button>
          )}
          <button className="primary-button submit-button upload-submit-button upload-action-button" type="submit" disabled={!pendingFiles.length || isUploading}>
            {isUploading
              ? <><span className="spinner" /> Uploading...</>
              : pendingFiles.length
                ? <>{pendingFiles.length > 1 ? 'Upload Resumes' : 'Upload Resume'} <Icon name="arrow" size={18} /></>
                : files.length ? 'Uploaded' : 'Upload Resume'}
          </button>
        </div>
      </form>
    </section>
  )
}

export default UploadPage
