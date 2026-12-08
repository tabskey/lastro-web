import { Link, Navigate, Route, Routes } from 'react-router'
import { ThemeToggle } from './components/ThemeToggle'
import RegisterPage from './pages/RegisterPage'

export default function App() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 bg-surface p-6">
      <header className="flex h-11 items-center justify-between">
        <span className="text-logo font-bold tracking-brand">Lastro</span>
        <ThemeToggle />
      </header>
      <main className="flex flex-col gap-6">
        <Routes>
          <Route path="/" element={<Navigate to="/cadastro" replace />} />
          <Route path="/cadastro" element={<RegisterPage />} />
          {/* Placeholder: T-505 replaces it with the real login screen. */}
          <Route
            path="/entrar"
            element={
              <div className="flex flex-col gap-6">
                <h1 className="text-2xl leading-8 font-bold">Entre na sua conta</h1>
                <Link to="/cadastro" className="font-semibold text-brand">
                  Criar conta
                </Link>
              </div>
            }
          />
          <Route path="/painel" element={<h1 className="text-2xl leading-8 font-bold">Seu painel</h1>} />
        </Routes>
      </main>
    </div>
  )
}
