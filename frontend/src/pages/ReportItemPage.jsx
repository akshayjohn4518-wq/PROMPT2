import { Camera, Info, Lock, MapPin, Package, Send, UserRound } from 'lucide-react'
import { useRef, useState } from 'react'
import { ClueEditor, newClue } from '../components/report/ClueEditor'
import { ImageDropzone } from '../components/report/ImageDropzone'
import { ReportTypeToggle } from '../components/report/ReportTypeToggle'
import { SubmissionSuccess } from '../components/report/SubmissionSuccess'
import { validateReport } from '../components/report/validateReport'
import { Button } from '../components/ui/Button'
import { FormField, FormSection, Select, TextArea, TextInput } from '../components/ui/FormField'
import { PageHeader } from '../components/ui/PageHeader'
import { CATEGORIES } from '../config/reports'
import { getErrorMessage, getFieldErrors } from '../services/apiClient'
import { reportService } from '../services/reportService'
import { toLocalInputValue } from '../utils/format'

const EMPTY = {
  report_type: '',
  item_name: '',
  category: '',
  description: '',
  incident_date: '',
  location_name: '',
  latitude: '',
  longitude: '',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
}

// Order used to scroll to the first invalid field.
const FIELD_ORDER = ['report_type', 'item_name', 'category', 'description', 'incident_date', 'location_name', 'latitude', 'longitude', 'image', 'identifying_details', 'contact_name', 'contact_email', 'contact_phone']

export function ReportItemPage() {
  // Sensitive values live only in component state: never localStorage/sessionStorage.
  const [values, setValues] = useState(EMPTY)
  const [clues, setClues] = useState(() => [newClue()])
  const [image, setImage] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const submittingRef = useRef(false)
  const formRef = useRef(null)

  const set = (field) => (e) => {
    const value = e?.target ? e.target.value : e
    setValues((v) => ({ ...v, [field]: value }))
    if (errors[field]) setErrors(({ [field]: _removed, ...rest }) => rest)
  }

  const focusFirstError = (errs) => {
    const first = FIELD_ORDER.find((f) => errs[f])
    const el = first && formRef.current?.querySelector(`[data-field="${first}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const reset = () => {
    setValues(EMPTY)
    setClues([newClue()])
    setImage(null)
    setErrors({})
    setFormError(null)
    setResult(null)
    setProgress(null)
    window.scrollTo({ top: 0 })
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    if (submittingRef.current) return // guards against double clicks before re-render

    const clientErrors = validateReport(values, clues)
    if (errors.image) clientErrors.image = errors.image
    setErrors(clientErrors)
    setFormError(null)
    if (Object.keys(clientErrors).length) {
      setFormError({ kind: 'validation', message: 'Please fix the highlighted fields.' })
      focusFirstError(clientErrors)
      return
    }

    const form = new FormData()
    Object.entries(values).forEach(([k, v]) => {
      if (k === 'incident_date') form.append(k, new Date(v).toISOString())
      else if (v.trim() !== '') form.append(k, v.trim())
    })
    const filledClues = clues.filter((c) => c.detail.trim()).map(({ type, detail }) => ({ type, detail: detail.trim() }))
    form.append('identifying_details', JSON.stringify({ clues: filledClues }))
    if (image) form.append('image', image, image.name)

    submittingRef.current = true
    setSubmitting(true)
    setProgress(image ? 0 : null)
    try {
      const data = await reportService.create(form, {
        onUploadProgress: (e) => image && e.total && setProgress(Math.round((e.loaded / e.total) * 100)),
      })
      setResult(data)
      // Drop sensitive form data from memory once it is saved.
      setValues(EMPTY)
      setClues([newClue()])
      setImage(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      if (Object.keys(fieldErrors).length) {
        setErrors(fieldErrors)
        setFormError({ kind: 'validation', message: 'The server rejected some fields. Please review them.' })
        focusFirstError(fieldErrors)
      } else {
        setFormError({ kind: 'server', message: getErrorMessage(err) })
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
      setProgress(null)
    }
  }

  const isLost = values.report_type === 'lost'
  const dateLabel = values.report_type ? (isLost ? 'Date lost' : 'Date found') : 'Date lost / found'

  if (result) {
    return (
      <div className="mx-auto max-w-3xl space-y-8">
        <PageHeader eyebrow="Report Item" title="Case file opened" />
        <SubmissionSuccess result={result} onReset={reset} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader
        eyebrow="Report Item"
        title="File a report"
        description="Tell the detective what was lost or found. Public details help find matches; private clues prove ownership later."
      />

      <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-6">
        <fieldset disabled={submitting} className="space-y-6">
          <div data-field="report_type">
            <FormSection step="A" title="Report type">
              <ReportTypeToggle value={values.report_type} onChange={set('report_type')} error={errors.report_type} />
            </FormSection>
          </div>

          <FormSection icon={Package} title="Item information" description="Shown publicly on the report.">
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id="item_name" label="Item name" error={errors.item_name} className="sm:col-span-2">
                <div data-field="item_name">
                  <TextInput id="item_name" value={values.item_name} onChange={set('item_name')} error={errors.item_name} maxLength={120} placeholder="e.g. Black leather backpack" />
                </div>
              </FormField>
              <FormField id="category" label="Category" error={errors.category}>
                <div data-field="category">
                  <Select id="category" value={values.category} onChange={set('category')} error={errors.category}>
                    <option value="">Select a category</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>
              </FormField>
              <FormField id="incident_date" label={dateLabel} error={errors.incident_date}>
                <div data-field="incident_date">
                  <TextInput id="incident_date" type="datetime-local" value={values.incident_date} onChange={set('incident_date')} error={errors.incident_date} max={toLocalInputValue(new Date())} className="[color-scheme:dark]" />
                </div>
              </FormField>
              <FormField id="description" label="Description" error={errors.description} hint="Colour, brand, size, condition: anything visible. Keep hidden details for the private section." className="sm:col-span-2">
                <div data-field="description">
                  <TextArea id="description" rows={4} value={values.description} onChange={set('description')} error={errors.description} maxLength={2000} />
                </div>
              </FormField>
            </div>
          </FormSection>

          <FormSection icon={MapPin} title="Location" description="Where it was lost or found.">
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id="location_name" label="Location name" error={errors.location_name} className="sm:col-span-2">
                <div data-field="location_name">
                  <TextInput id="location_name" value={values.location_name} onChange={set('location_name')} error={errors.location_name} maxLength={200} placeholder="e.g. Central Library, 2nd floor reading room" />
                </div>
              </FormField>
              <FormField id="latitude" label="Latitude" optional error={errors.latitude}>
                <div data-field="latitude">
                  <TextInput id="latitude" inputMode="decimal" value={values.latitude} onChange={set('latitude')} error={errors.latitude} placeholder="e.g. 12.9716" />
                </div>
              </FormField>
              <FormField id="longitude" label="Longitude" optional error={errors.longitude}>
                <div data-field="longitude">
                  <TextInput id="longitude" inputMode="decimal" value={values.longitude} onChange={set('longitude')} error={errors.longitude} placeholder="e.g. 77.5946" />
                </div>
              </FormField>
            </div>
          </FormSection>

          <div data-field="image">
            <FormSection icon={Camera} title="Photograph" description="Optional but strongly recommended. Stored privately; shown only through this app.">
              <ImageDropzone
                file={image}
                onChange={setImage}
                error={errors.image}
                onError={(msg) => setErrors(({ image: _old, ...rest }) => (msg ? { ...rest, image: msg } : rest))}
                disabled={submitting}
              />
            </FormSection>
          </div>

          <div data-field="identifying_details">
            <FormSection
              icon={Lock}
              title="Ownership clues"
              badge={<span className="rounded-md bg-warning-soft px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-warning">Private</span>}
              description={isLost ? 'Required for lost items.' : 'Optional for found items: note anything only the owner would know to confirm.'}
            >
              <div className="mb-4 flex gap-3 rounded-lg border border-line bg-canvas px-4 py-3 text-[13px] leading-5 text-fg-muted">
                <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <p>
                  These details are <span className="text-fg">never shown publicly</span>. They are used later to verify that a claimant is the real owner. Add things not visible in the photo: serial numbers, hidden scratches, stickers, contents, personal markings.
                </p>
              </div>
              <ClueEditor clues={clues} onChange={(next) => { setClues(next); if (errors.identifying_details) setErrors(({ identifying_details: _r, ...rest }) => rest) }} error={errors.identifying_details} disabled={submitting} />
            </FormSection>
          </div>

          <FormSection icon={UserRound} title="Contact details" description="Used to coordinate recovery. Not shown on public listings.">
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id="contact_name" label="Name" error={errors.contact_name}>
                <div data-field="contact_name">
                  <TextInput id="contact_name" autoComplete="name" value={values.contact_name} onChange={set('contact_name')} error={errors.contact_name} maxLength={120} />
                </div>
              </FormField>
              <FormField id="contact_email" label="Email" error={errors.contact_email}>
                <div data-field="contact_email">
                  <TextInput id="contact_email" type="email" autoComplete="email" value={values.contact_email} onChange={set('contact_email')} error={errors.contact_email} maxLength={254} />
                </div>
              </FormField>
              <FormField id="contact_phone" label="Phone" optional error={errors.contact_phone}>
                <div data-field="contact_phone">
                  <TextInput id="contact_phone" type="tel" autoComplete="tel" value={values.contact_phone} onChange={set('contact_phone')} error={errors.contact_phone} maxLength={32} />
                </div>
              </FormField>
            </div>
          </FormSection>
        </fieldset>

        <div className="sticky bottom-0 -mx-4 border-t border-line bg-canvas/95 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-5">
          {formError && (formError.kind === 'server' || Object.keys(errors).length > 0) && (
            <p className="mb-3 text-[13px] text-danger" role="alert">
              {formError.message}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-fg-subtle">
              {submitting
                ? progress != null && progress < 100
                  ? `Uploading photo… ${progress}%`
                  : 'Saving report…'
                : 'Review the details, then submit.'}
            </p>
            <Button type="submit" variant="primary" icon={Send} loading={submitting} disabled={submitting}>
              {submitting ? 'Submitting…' : 'Submit report'}
            </Button>
          </div>
          {submitting && progress != null && (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              <div className="h-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      </form>
    </div>
  )
}
