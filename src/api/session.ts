// In-memory only: the access token is never written to Web Storage.
let accessToken: string | null = null
let expiredNotified = false
let inflightRefresh: Promise<boolean> | null = null
type SessionHandler = () => void
let handlers: Array<SessionHandler> = []

export const getAccessToken = () => accessToken
export const setAccessToken = (token: string) => {
  accessToken = token
  expiredNotified = false
}
export const clearSession = () => {
  accessToken = null
}

export function onSessionExpired(handler: SessionHandler) {
  handlers.push(handler)
  return () => {
    handlers = handlers.filter((h) => h !== handler)
  }
}
export function notifySessionExpired() {
  if (expiredNotified) return
  expiredNotified = true
  handlers.forEach((h) => h())
}

// Shared in-flight slot lives here so auth.ts and the test reset avoid a circular import.
export const getInflightRefresh = () => inflightRefresh
export const setInflightRefresh = (p: Promise<boolean> | null) => {
  inflightRefresh = p
}

export function resetSessionForTests() {
  accessToken = null
  handlers = []
  expiredNotified = false
  inflightRefresh = null
}
