import { clearSession, getInflightRefresh, setAccessToken, setInflightRefresh } from './session'

async function doRefresh(): Promise<boolean> {
  try {
    const response = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    if (!response.ok) {
      clearSession()
      return false
    }
    const { accessToken } = (await response.json()) as { accessToken?: unknown }
    if (typeof accessToken !== 'string') {
      clearSession()
      return false
    }
    setAccessToken(accessToken)
    return true
  } catch {
    clearSession()
    return false
  }
}

// Single-flight (and cross-tab via Web Locks): the server rotates the refresh token,
// so a concurrent refresh counts as reuse and revokes the whole session family.
// Without navigator.locks (no secure context) there is no cross-tab protection: the front must run on localhost.
export function refreshSession(): Promise<boolean> {
  const inflight = getInflightRefresh()
  if (inflight) return inflight
  const work = navigator.locks?.request
    ? Promise.resolve(navigator.locks.request('lastro-refresh', () => doRefresh()))
    : doRefresh()
  const promise = work.finally(() => setInflightRefresh(null))
  setInflightRefresh(promise)
  return promise
}

export type LoginResult = 'ok' | 'invalid' | 'rate-limited' | 'error'

export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const response = await fetch('/api/v1/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (response.status === 401) return 'invalid'
    if (response.status === 429) return 'rate-limited'
    if (!response.ok) return 'error'
    const { accessToken } = (await response.json()) as { accessToken?: unknown }
    if (typeof accessToken !== 'string') return 'error'
    setAccessToken(accessToken)
    return 'ok'
  } catch {
    return 'error'
  }
}
