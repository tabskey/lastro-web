import { refreshSession } from './auth'
import { clearSession, getAccessToken, notifySessionExpired } from './session'

function send(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  const token = getAccessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(path, { ...init, headers })
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const sentToken = getAccessToken()
  const response = await send(path, init)
  if (response.status !== 401 || path.startsWith('/api/v1/auth/')) return response
  // Token already rotated by another request: retry with it instead of refreshing again.
  const current = getAccessToken()
  const refreshed = current !== null && current !== sentToken ? true : await refreshSession()
  if (!refreshed) {
    notifySessionExpired()
    return response
  }
  // shortcut: a ReadableStream body can't be replayed on retry; no caller sends streams today
  const retry = await send(path, init)
  if (retry.status === 401) {
    clearSession()
    notifySessionExpired()
  }
  return retry
}
