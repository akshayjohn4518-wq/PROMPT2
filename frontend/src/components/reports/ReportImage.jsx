import { ImageOff } from 'lucide-react'
import { useState } from 'react'
import { apiUrl } from '../../services/apiClient'

/** Image served by the backend proxy. Falls back gracefully (e.g. HEIC in browsers that can't render it). */
export function ReportImage({ imageUrl, alt, className = '', iconClassName = 'size-6' }) {
  const [failed, setFailed] = useState(false)

  if (!imageUrl || failed) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1.5 bg-surface-2 text-fg-subtle ${className}`}>
        <ImageOff className={iconClassName} aria-hidden="true" />
        <span className="text-[11px]">{imageUrl ? 'Preview unavailable' : 'No photo'}</span>
      </div>
    )
  }
  return (
    <img
      src={apiUrl(imageUrl)}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`bg-surface-2 object-cover ${className}`}
    />
  )
}
