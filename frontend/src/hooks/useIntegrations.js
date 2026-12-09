import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from '../services/apiClient'
import { systemService } from '../services/systemService'

export function useIntegrations({ enabled = true } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await systemService.getIntegrations())
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (enabled) refresh()
  }, [enabled, refresh])

  return { data, loading, error, refresh }
}
