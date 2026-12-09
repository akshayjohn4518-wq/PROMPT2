import axios from 'axios'
import { API_BASE_URL } from '../config/env'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
})

/** Normalise Axios errors into a readable message. */
export function getErrorMessage(error) {
  if (error?.response) {
    const detail = error.response.data?.detail
    if (typeof detail === 'string') return detail
    return `Request failed with status ${error.response.status}`
  }
  if (error?.code === 'ECONNABORTED') return 'The request timed out.'
  if (error?.request) return 'Cannot reach the backend. Is the API server running?'
  return error?.message || 'Unexpected error.'
}

/** Field-level errors from a 422 response, as { field: message }. */
export function getFieldErrors(error) {
  const list = error?.response?.status === 422 ? error.response.data?.errors : null
  if (!Array.isArray(list)) return {}
  return list.reduce((acc, { field, message }) => {
    if (field && !acc[field]) acc[field] = message
    return acc
  }, {})
}

/** Absolute URL for a backend-relative path such as /api/reports/{id}/image. */
export function apiUrl(path) {
  return path ? `${apiClient.defaults.baseURL}${path}` : null
}
