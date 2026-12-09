import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ACCEPTED_IMAGE_EXTENSIONS, ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '../../config/reports'
import { formatBytes } from '../../utils/format'
import { Button } from '../ui/Button'

export function validateImageFile(file) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type) && !ACCEPTED_IMAGE_EXTENSIONS.includes(ext)) {
    return 'Unsupported file type. Use JPEG, PNG, WebP, HEIC or HEIF.'
  }
  if (file.size > MAX_IMAGE_BYTES) return `The image is ${formatBytes(file.size)}; the limit is 10 MB.`
  if (file.size === 0) return 'The image file is empty.'
  return null
}

export function ImageDropzone({ file, onChange, error, onError, disabled }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [previewFailed, setPreviewFailed] = useState(false)

  useEffect(() => {
    if (!file) return undefined
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    setPreviewFailed(false)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const accept = (candidate) => {
    if (!candidate) return
    const problem = validateImageFile(candidate)
    if (problem) {
      onError(problem)
      return
    }
    onError(null)
    onChange(candidate)
  }

  const onDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    if (!disabled) accept(event.dataTransfer.files?.[0])
  }

  const openPicker = () => inputRef.current?.click()

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={[...ACCEPTED_IMAGE_TYPES, '.heic', '.heif'].join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-label="Item photograph"
        data-testid="image-input"
        onChange={(e) => {
          accept(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {file ? (
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface-2 p-3 sm:flex-row sm:items-center">
          <div className="flex h-40 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-canvas sm:size-28">
            {previewUrl && !previewFailed ? (
              <img src={previewUrl} alt="Selected item" className="size-full object-cover" onError={() => setPreviewFailed(true)} />
            ) : (
              <span className="px-2 text-center text-[11px] text-fg-subtle">Preview not supported for this format</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-fg">{file.name}</p>
            <p className="mt-0.5 font-mono text-xs text-fg-subtle">
              {formatBytes(file.size)} · {file.type || 'unknown type'}
            </p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" icon={RefreshCw} onClick={openPicker} disabled={disabled}>
                Replace
              </Button>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => onChange(null)} disabled={disabled}>
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={openPicker}
          onDragOver={(e) => {
            e.preventDefault()
            if (!disabled) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          disabled={disabled}
          className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
            dragging ? 'border-accent bg-accent-soft' : error ? 'border-danger/60' : 'border-line-strong hover:border-accent/50 hover:bg-surface-2'
          }`}
        >
          <ImagePlus className="size-6 text-fg-muted" aria-hidden="true" />
          <span className="text-sm font-medium text-fg">Drop a photo here, or click to browse</span>
          <span className="text-xs text-fg-subtle">JPEG, PNG, WebP, HEIC or HEIF · up to 10 MB</span>
        </button>
      )}
      {error && (
        <p className="mt-2 text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
