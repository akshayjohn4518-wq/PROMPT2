import { apiClient } from './apiClient'

const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null))

export const matchService = {
  /** Start an investigation run. Resolves with the run (202), or the running one (409). */
  async startRun() {
    const res = await apiClient.post('/api/matches/run', null, { validateStatus: (s) => s === 202 || s === 409 })
    return { run: res.data, alreadyRunning: res.status === 409 }
  },
  /** Current or most recent run; null if none since the server started. */
  async latestRun() {
    const res = await apiClient.get('/api/matches/run', { validateStatus: (s) => s === 200 || s === 404 })
    return res.status === 200 ? res.data : null
  },
  async stats() {
    const { data } = await apiClient.get('/api/matches/stats')
    return data
  },
  async list(params = {}) {
    const { data } = await apiClient.get('/api/matches', { params: clean(params) })
    return data
  },
  async get(id) {
    const { data } = await apiClient.get(`/api/matches/${encodeURIComponent(id)}`)
    return data
  },
  async reportAnalysis(reportId) {
    const { data } = await apiClient.get(`/api/reports/${encodeURIComponent(reportId)}/analysis`)
    return data
  },
}
