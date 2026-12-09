import { MAX_CLUES } from '../../config/reports'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/
const PHONE_RE = /^\+?[0-9 ()\-.]{6,24}$/

/** Client-side checks mirroring the backend rules. Returns { field: message }. */
export function validateReport(values, clues) {
  const e = {}
  const len = (v) => v.trim().length

  if (!values.report_type) e.report_type = 'Choose whether you lost or found this item.'
  if (len(values.item_name) < 2) e.item_name = 'Enter the item name (at least 2 characters).'
  else if (len(values.item_name) > 120) e.item_name = 'Keep the item name under 120 characters.'
  if (!values.category) e.category = 'Choose a category.'
  if (len(values.description) < 10) e.description = 'Describe the item in at least 10 characters.'
  else if (len(values.description) > 2000) e.description = 'Keep the description under 2000 characters.'

  if (!values.incident_date) e.incident_date = 'Enter the date and time.'
  else {
    const d = new Date(values.incident_date)
    if (Number.isNaN(d.getTime())) e.incident_date = 'Enter a valid date.'
    else if (d.getTime() > Date.now() + 10 * 60 * 1000) e.incident_date = 'The date cannot be in the future.'
  }

  if (len(values.location_name) < 2) e.location_name = 'Enter where it happened.'
  const hasLat = values.latitude.trim() !== ''
  const hasLng = values.longitude.trim() !== ''
  if (hasLat !== hasLng) e.latitude = 'Provide both latitude and longitude, or neither.'
  if (hasLat) {
    const lat = Number(values.latitude)
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) e.latitude = 'Latitude must be between -90 and 90.'
  }
  if (hasLng) {
    const lng = Number(values.longitude)
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) e.longitude = 'Longitude must be between -180 and 180.'
  }

  const filled = clues.filter((c) => c.detail.trim())
  if (values.report_type === 'lost' && filled.length === 0)
    e.identifying_details = 'Add at least one private clue so ownership can be verified later.'
  else if (filled.some((c) => len(c.detail) < 3)) e.identifying_details = 'Each clue needs at least 3 characters.'
  else if (filled.length > MAX_CLUES) e.identifying_details = `Add at most ${MAX_CLUES} clues.`

  if (len(values.contact_name) < 2) e.contact_name = 'Enter your name.'
  if (!EMAIL_RE.test(values.contact_email.trim())) e.contact_email = 'Enter a valid email address.'
  if (values.contact_phone.trim() && !PHONE_RE.test(values.contact_phone.trim()))
    e.contact_phone = 'Use digits, spaces and + ( ) - . only.'
  return e
}
