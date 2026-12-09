import { KeyRound, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { claimService } from '../../services/claimService'
import { getErrorMessage } from '../../services/apiClient'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'
import { FormField, TextInput } from '../ui/FormField'

/** Start (or resume) ownership verification for a match. */
export function StartClaimPanel({ matchId, matchStatus }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (matchStatus === 'verified') {
    return (
      <Card>
        <CardHeader icon={ShieldCheck} title="Ownership verified" description="A claim for this match has been verified. Handover is arranged separately." />
      </Card>
    )
  }

  async function start(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const claim = await claimService.start(matchId, { claimant_name: name, claimant_email: email })
      // The email is passed in navigation state (memory only), never stored in the browser.
      navigate(`/claims/${claim.id}`, { state: { email } })
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader
        icon={KeyRound}
        title="Is this your item? Verify ownership"
        description="A match score is not proof of ownership. You will be asked questions about private details that only the owner should know. Answering them is required before any handover can be arranged."
      />
      <CardBody>
        <form onSubmit={start} className="grid gap-4 sm:grid-cols-2">
          <FormField id="claimant-name" label="Your name">
            <TextInput id="claimant-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={120} required autoComplete="name" />
          </FormField>
          <FormField id="claimant-email" label="Your email" hint="Used to confirm your answers belong to this claim.">
            <TextInput id="claimant-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} required autoComplete="email" />
          </FormField>
          {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" icon={ShieldCheck} loading={busy} disabled={busy}>
              {busy ? 'Preparing questions…' : 'Start verification'}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}
