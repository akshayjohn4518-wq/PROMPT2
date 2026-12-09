import { apiClient } from './apiClient'

export const reportService = {
  /** Submit a report as multipart/form-data. Private clues travel only in this request. */
  async create(formData, { onUploadProgress } = {}) {
    const { data } = await apiClient.post('/api/reports', formData, {
      timeout: 120000,
      onUploadProgress,
    })
    return data
  },
  async list(params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null))
    const { data } = await apiClient.get('/api/reports', { params: clean })
    return data
  },
  async get(id) {
    const { data } = await apiClient.get(`/api/reports/${encodeURIComponent(id)}`)
    return data
  },
  async stats() {
    const { data } = await apiClient.get('/api/reports/stats')
    return data
  },
}
