import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { login as apiLogin, refreshSession, type LoginResult } from '../api/auth'
import { clearSession, getAccessToken, onSessionExpired } from '../api/session'
import { readClaims } from './claims'

export type AuthState = {
  status: 'loading' | 'authenticated' | 'anonymous'
  customer: { id: string; name: string } | null
  login(email: string, password: string): Promise<LoginResult>
  logout(): Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)
type Session = Pick<AuthState, 'status' | 'customer'>

// Status follows token presence; the display claims may be unreadable, so customer can be null.
const fromToken = (): Session => {
  const token = getAccessToken()
  return { status: token ? 'authenticated' : 'anonymous', customer: token ? readClaims(token) : null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [session, setSession] = useState<Session>({ status: 'loading', customer: null })

  useEffect(() => {
    // refreshSession is single-flight, so StrictMode's double effect shares one request.
    let active = true
    void refreshSession().then(() => active && setSession(fromToken()))
    return () => {
      active = false
    }
  }, [])

  useEffect(
    () =>
      onSessionExpired(() => {
        clearSession()
        setSession(fromToken())
        navigate('/entrar', { replace: true })
      }),
    [navigate],
  )

  const login = useCallback(async (email: string, password: string) => {
    const outcome = await apiLogin(email, password)
    if (outcome === 'ok') setSession(fromToken())
    return outcome
  }, [])

  const logout = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' })
    } catch {
      // Offline logout still ends the local session.
    }
    clearSession()
    setSession(fromToken())
    navigate('/entrar', { replace: true })
  }, [navigate])

  return <AuthContext value={{ ...session, login, logout }}>{children}</AuthContext>
}

// eslint-disable-next-line react-refresh/only-export-components -- hook and provider live together by design
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
