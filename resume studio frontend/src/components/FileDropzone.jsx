import { useState } from 'react'
import Icon from './Icon'
import PdfFileIcon from './PdfFileIcon'

function getStatusLabel(status) {
  if (status === 'complete') return 'Done'
  if (status === 'duplicate') return 'Already exists'
  if (status === 'failed') return 'Failed'
  if (status === 'uploading') return 'Uploading'
  return 'Queued'
}

function FileDropzone({
  files,
  uploadResults = [],
  onFilesSelect,
  onBrowseFiles,
  onRemoveFile,
  disabled,
}) {
  const [isDragging, setIsDragging] = useState(false)
  const resultByFile = new Map(uploadResults.map((result) => [result.file, result]))

  return (
    files.length ? (
        <section
          className={`upload-queue-panel${isDragging ? ' is-dragging' : ''}`}
          aria-label="Upload queue"
          onDragOver={(event) => {
            event.preventDefault()
            if (!disabled) setIsDragging(true)
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false)
          }}
          onDrop={(event) => {
            event.preventDefault()
            setIsDragging(false)
            if (!disabled) onFilesSelect(Array.from(event.dataTransfer.files ?? []))
          }}
        >
          <div className="upload-box-heading">
            <h2>Upload queue</h2>
            <p>{files.length} {files.length === 1 ? 'resume' : 'resumes'} in queue</p>
          </div>
          <ul className="upload-queue-list">
            {files.map((file) => {
              const status = resultByFile.get(file)?.status ?? 'queued'

              return (
                <li
                  className={`upload-queue-item status-${status}`}
                  key={`${file.name}-${file.size}-${file.lastModified}`}
                >
                  <div className="upload-queue-file">
                    <PdfFileIcon size={12} className="pdf-file-icon--queue" />
                    <span className="file-details">
                      <strong title={file.name}>{file.name}</strong>
                      <span>{(file.size / (1024 * 1024)).toFixed(2)} MB</span>
                    </span>
                    <span className={`upload-file-status status-${status}`}>{getStatusLabel(status)}</span>
                  </div>
                  <button
                    className="remove-file"
                    type="button"
                    aria-label={status === 'uploading'
                      ? `Cancel upload for ${file.name}`
                      : `Remove ${file.name} from the upload list`}
                    onClick={() => onRemoveFile(file)}
                  >
                    <Icon name="close" size={17} />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : (
        <div
          className={`drop-zone${isDragging ? ' is-dragging' : ''}`}
          onDragOver={(event) => {
            event.preventDefault()
            if (!disabled) setIsDragging(true)
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false)
          }}
          onDrop={(event) => {
            event.preventDefault()
            setIsDragging(false)
            if (!disabled) onFilesSelect(Array.from(event.dataTransfer.files ?? []))
          }}
        >
          <span className="drop-icon"><Icon name="cloud" size={34} /></span>
          <strong>Drop files here</strong>
          <span className="file-format-hint">PDF only</span>
          <button
            className="browse-button"
            type="button"
            disabled={disabled}
            onClick={onBrowseFiles}
          >
            Browse files
          </button>
        </div>
      )
  )
}

export default FileDropzone
