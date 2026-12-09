import { apiClient } from './apiClient'

export const systemService = {
  async getHealth() {
    const { data } = await apiClient.get('/api/health')
    return data
  },
  async getIntegrations() {
    const { data } = await apiClient.get('/api/health/integrations', { timeout: 30000 })
    return data
  },
  async testGemini(prompt) {
    const { data } = await apiClient.post('/api/ai/test', prompt ? { prompt } : {}, { timeout: 60000 })
    return data
  },
}
