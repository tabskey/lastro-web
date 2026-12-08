import type { ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { useAuth } from './auth/AuthProvider'
import { ThemeToggle } from './components/ThemeToggle'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'

const Loading = () => (
  <p role="status" className="p-6 text-body text-ink-muted">
    Carregando…
  </p>
)

// Routes wait for the session; public ones bounce authenticated users to the panel.
function Guard({ need, children }: { need: 'authenticated' | 'anonymous'; children: ReactNode }) {
  const { status } = useAuth()
  // Loading blocks both kinds: a login before the mount refresh settles could be wiped by its 401.
  if (status === 'loading') return <Loading />
  if (status === need) return children
  return <Navigate to={need === 'authenticated' ? '/entrar' : '/painel'} replace />
}

function Layout() {
  const { status, logout } = useAuth()
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 bg-surface p-6">
      <header className="flex h-11 items-center justify-between">
        <span className="text-logo font-bold tracking-brand">Lastro</span>
        <div className="flex gap-2">
          <ThemeToggle />
          {status === 'authenticated' && (
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sair"
              className="flex h-11 w-11 items-center justify-center rounded-md border border-line bg-surface-raised text-ink"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />
              </svg>
            </button>
          )}
        </div>
      </header>
      <main className="flex flex-col gap-6">
        <Outlet />
      </main>
    </div>
  )
}

function Home() {
  const { status } = useAuth()
  if (status === 'loading') return <Loading />
  return <Navigate to={status === 'authenticated' ? '/painel' : '/entrar'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route
        path="/entrar"
        element={
          <Guard need="anonymous">
            <LoginPage />
          </Guard>
        }
      />
      <Route element={<Layout />}>
        <Route
          path="/cadastro"
          element={
            <Guard need="anonymous">
              <RegisterPage />
            </Guard>
          }
        />
        <Route
          path="/painel"
          element={
            <Guard need="authenticated">
              {/* Placeholder: T-506 replaces it. */}
              <h1 className="text-2xl leading-8 font-bold">Seu painel</h1>
            </Guard>
          }
        />
      </Route>
    </Routes>
  )
}
