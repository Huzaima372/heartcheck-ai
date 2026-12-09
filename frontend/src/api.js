// API client. Set VITE_API_URL on Vercel to your Render URL.
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').trim().replace(/\/+$/, '')

export async function api(path, { method = 'GET', body, timeout = 75000 } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    throw new Error(err.name === 'AbortError'
      ? 'The server took too long to respond. It may be waking up, please try again.'
      : `Cannot reach the API at ${API_URL}. On Render's free plan it can take up to a minute to wake up.`)
  } finally {
    clearTimeout(timer)
  }
  let data = {}
  try { data = await res.json() } catch { /* empty */ }
  if (!res.ok) {
    const d = data.detail
    throw new Error(typeof d === 'string' ? d : Array.isArray(d)
      ? d.map((x) => `${x.loc?.at(-1) ?? ''}: ${x.msg}`).join('; ')
      : `Request failed (${res.status}).`)
  }
  return data
}

export const predict = (patient) => api('/api/predict', { method: 'POST', body: patient })
export const getModelInfo = () => api('/api/model-info')
export const getHealth = () => api('/health')

// Small localStorage helpers (wrapped: storage may be unavailable).
export function readStore(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback } catch { return fallback }
}
export function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
}
