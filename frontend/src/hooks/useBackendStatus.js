import { useContext } from 'react'
import { BackendStatusContext } from '../context/statusContext'

export function useBackendStatus() {
  const ctx = useContext(BackendStatusContext)
  if (!ctx) throw new Error('useBackendStatus must be used inside <BackendStatusProvider>')
  return ctx
}
