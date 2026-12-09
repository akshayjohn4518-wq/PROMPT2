import { Plus, X } from 'lucide-react'
import { CLUE_TYPES, MAX_CLUES } from '../../config/reports'
import { Button } from '../ui/Button'
import { Select, TextInput } from '../ui/FormField'

let nextId = 0
export const newClue = (type = 'serial_number') => ({ key: `clue-${nextId++}`, type, detail: '' })

export function ClueEditor({ clues, onChange, error, disabled }) {
  const update = (key, patch) => onChange(clues.map((c) => (c.key === key ? { ...c, ...patch } : c)))
  const remove = (key) => onChange(clues.filter((c) => c.key !== key))

  return (
    <div className="space-y-3">
      {clues.map((clue, index) => (
        <div key={clue.key} className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <span className="hidden pt-2.5 font-mono text-[11px] text-fg-subtle sm:block">{String(index + 1).padStart(2, '0')}</span>
          <Select
            id={`${clue.key}-type`}
            aria-label={`Clue ${index + 1} type`}
            value={clue.type}
            onChange={(e) => update(clue.key, { type: e.target.value })}
            disabled={disabled}
            className="sm:w-56"
          >
            {CLUE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
          <div className="flex flex-1 gap-2">
            <TextInput
              id={`${clue.key}-detail`}
              aria-label={`Clue ${index + 1} detail`}
              value={clue.detail}
              maxLength={500}
              placeholder="e.g. Serial ends in 4F2K, scratch under the battery cover"
              onChange={(e) => update(clue.key, { detail: e.target.value })}
              disabled={disabled}
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => remove(clue.key)}
              disabled={disabled}
              className="shrink-0 rounded-lg border border-line px-2.5 text-fg-muted hover:bg-surface-2 hover:text-fg"
              aria-label={`Remove clue ${index + 1}`}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ))}

      {clues.length === 0 && <p className="text-[13px] text-fg-subtle">No clues added yet.</p>}

      <div className="flex items-center justify-between gap-3">
        <Button
          size="sm"
          icon={Plus}
          onClick={() => onChange([...clues, newClue('other')])}
          disabled={disabled || clues.length >= MAX_CLUES}
        >
          Add clue
        </Button>
        <span className="font-mono text-[11px] text-fg-subtle">
          {clues.length}/{MAX_CLUES}
        </span>
      </div>
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
