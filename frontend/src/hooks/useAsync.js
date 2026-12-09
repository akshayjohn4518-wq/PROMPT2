import { useCallback, useEffect, useRef, useState } from 'react'
import { getErrorMessage } from '../services/apiClient'

/** Runs `fn` whenever `deps` change; ignores responses from superseded calls. */
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null, status: null })
  const callId = useRef(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)

  const load = useCallback(async () => {
    const id = ++callId.current
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const data = await run()
      if (id === callId.current) setState({ data, loading: false, error: null, status: 200 })
    } catch (err) {
      if (id === callId.current)
        setState({ data: null, loading: false, error: getErrorMessage(err), status: err?.response?.status ?? null })
    }
  }, [run])

  useEffect(() => {
    load()
  }, [load])

  return { ...state, reload: load }
}
