// Must match the backend enums and the database CHECK constraints.
export const CATEGORIES = ['Electronics', 'Bags', 'Clothing', 'Accessories', 'Documents', 'Keys', 'Books', 'Other']

export const CLUE_TYPES = [
  { value: 'serial_number', label: 'Serial number' },
  { value: 'damage', label: 'Hidden scratch or damage' },
  { value: 'sticker', label: 'Unique sticker' },
  { value: 'contents', label: 'Contents inside' },
  { value: 'marking', label: 'Personal marking' },
  { value: 'feature', label: 'Distinctive feature' },
  { value: 'other', label: 'Other' },
]

export const STATUS_LABELS = {
  open: 'Open',
  matched: 'Matched',
  verified: 'Verified',
  recovered: 'Recovered',
  closed: 'Closed',
}

export const MAX_CLUES = 10
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
export const ACCEPTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']
