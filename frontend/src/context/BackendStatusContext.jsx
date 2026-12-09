import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getErrorMessage } from '../services/apiClient'
import { systemService } from '../services/systemService'
import { BackendStatusContext } from './statusContext'

const POLL_INTERVAL_MS = 30000

/**
 * Tracks whether the FastAPI backend is reachable.
 * status: 'checking' | 'online' | 'offline'
 */
export function BackendStatusProvider({ children }) {
  const [state, setState] = useState({ status: 'checking', health: null, error: null, checkedAt: null })
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const health = await systemService.getHealth()
      setState({ status: 'online', health, error: null, checkedAt: new Date() })
    } catch (error) {
      setState({ status: 'offline', health: null, error: getErrorMessage(error), checkedAt: new Date() })
    } finally {
      inFlight.current = false
    }
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [refresh])

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh])
  return <BackendStatusContext.Provider value={value}>{children}</BackendStatusContext.Provider>
}
