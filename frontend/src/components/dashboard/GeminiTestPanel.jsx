import { Sparkles, Terminal } from 'lucide-react'
import { useState } from 'react'
import { useBackendStatus } from '../../hooks/useBackendStatus'
import { getErrorMessage } from '../../services/apiClient'
import { systemService } from '../../services/systemService'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'

const DEFAULT_PROMPT = 'Reply with one short sentence confirming you are online as the Lost & Found Detective assistant.'

export function GeminiTestPanel() {
  const { status } = useBackendStatus()
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const run = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      setResult(await systemService.testGemini(prompt.trim()))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader
        icon={Terminal}
        title="Gemini connectivity test"
        description="Sends a short prompt through the backend. Keys never leave the server."
      />
      <CardBody>
        <form onSubmit={run} className="space-y-3">
          <label htmlFor="gemini-prompt" className="block text-xs font-medium text-fg-muted">
            Prompt
          </label>
          <textarea
            id="gemini-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={500}
            rows={3}
            className="w-full resize-none rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm text-fg placeholder:text-fg-subtle focus:border-accent/60 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[11px] text-fg-subtle">{prompt.length}/500</span>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              icon={Sparkles}
              loading={loading}
              disabled={status !== 'online' || !prompt.trim()}
            >
              Run test
            </Button>
          </div>
        </form>

        {(result || error) && (
          <div
            className={`mt-4 rounded-lg border px-4 py-3 ${error ? 'border-danger/30 bg-danger-soft' : 'border-line bg-canvas'}`}
            aria-live="polite"
          >
            {error ? (
              <p className="text-[13px] text-danger">{error}</p>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between gap-3 font-mono text-[11px] text-fg-subtle">
                  <span>{result.model}</span>
                  <span>{result.latency_ms} ms</span>
                </div>
                <p className="text-sm leading-6 whitespace-pre-wrap text-fg">{result.response}</p>
              </>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  )
}
