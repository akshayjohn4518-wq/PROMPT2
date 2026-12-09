import { apiClient } from './apiClient'

/** Ownership claims. Only questions and safe outcomes ever come back from the API. */
export const claimService = {
  /** Start (or resume) verification for a match. */
  async start(matchId, identity) {
    const { data } = await apiClient.post(`/api/claims/${encodeURIComponent(matchId)}/questions`, identity, { timeout: 90000 })
    return data
  },
  async submit(matchId, payload) {
    const { data } = await apiClient.post(`/api/claims/${encodeURIComponent(matchId)}`, payload, { timeout: 120000 })
    return data
  },
  async get(claimId) {
    const { data } = await apiClient.get(`/api/claims/${encodeURIComponent(claimId)}`)
    return data
  },
  async list(params = {}) {
    const { data } = await apiClient.get('/api/claims', { params })
    return data
  },
  async stats() {
    const { data } = await apiClient.get('/api/claims/stats')
    return data
  },
  /** Reviewer endpoints: the token lives only in component memory, never in storage. */
  async reviewQueue(token) {
    const { data } = await apiClient.get('/api/claims/review', { headers: { 'X-Reviewer-Token': token } })
    return data
  },
  async review(claimId, token, body) {
    const { data } = await apiClient.post(`/api/claims/${encodeURIComponent(claimId)}/review`, body, {
      headers: { 'X-Reviewer-Token': token },
    })
    return data
  },
}
