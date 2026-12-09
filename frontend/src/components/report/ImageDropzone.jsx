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
        <div className="glass flex flex-col gap-4 rounded-xl border border-accent/25 p-3 animate-fade sm:flex-row sm:items-center">
          <div className="relative flex h-48 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-canvas shadow-[0_0_28px_rgba(54,216,242,0.18)] sm:size-36">
            {previewUrl && !previewFailed ? (
              <img src={previewUrl} alt="Selected item" className="size-full object-cover animate-materialize" onError={() => setPreviewFailed(true)} />
            ) : (
              <span className="px-2 text-center text-[11px] text-fg-subtle">Preview not supported for this format</span>
            )}
            {disabled && (
              <span className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-accent/30 to-transparent animate-scan" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent">Photo captured</p>
            <p className="mt-1 truncate text-sm font-medium text-fg">{file.name}</p>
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
          className={`group relative flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed px-6 py-12 text-center transition-all duration-300 ${
            dragging
              ? 'scale-[1.01] border-accent bg-accent-soft shadow-[0_0_40px_rgba(54,216,242,0.25)]'
              : error
                ? 'border-danger/60'
                : 'border-line-strong bg-[radial-gradient(ellipse_at_center,rgba(54,216,242,0.07),transparent_65%)] hover:border-accent/50 hover:bg-surface-2'
          }`}
        >
          <span className="pointer-events-none relative mb-1 grid size-20 place-items-center" aria-hidden="true">
            <span className={`absolute inset-0 rounded-full border border-dashed border-accent/40 ${dragging ? 'animate-orbit' : 'group-hover:animate-orbit'}`} />
            <span className="absolute inset-3 rounded-full border border-violet/30" />
            <span className={`grid size-10 place-items-center rounded-full bg-accent/10 transition-transform duration-300 ${dragging ? 'scale-110' : 'group-hover:-translate-y-0.5'}`}>
              <ImagePlus className={`size-5 ${dragging ? 'text-accent' : 'text-fg-muted group-hover:text-accent'}`} />
            </span>
          </span>
          <span className="text-sm font-medium text-fg">{dragging ? 'Release to add the photo' : 'Drop a photo here, or click to browse'}</span>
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
