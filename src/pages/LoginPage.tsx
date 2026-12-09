import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider'

const INPUT = 'h-11 min-w-0 rounded-md bg-surface-raised text-body text-ink'
const LABEL = 'text-label leading-4.5 font-medium'
const MESSAGES = {
  invalid: 'E-mail ou senha incorretos.',
  'rate-limited': 'Muitas tentativas. Aguarde um minuto e tente de novo.',
  error: 'Não foi possível entrar agora. Tente de novo.',
}

function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} className="text-label leading-4.5 font-medium text-danger">
      {children}
    </span>
  )
}

export default function LoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [show, setShow] = useState(false)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    const found = {
      email: email.trim() ? undefined : 'Informe seu e-mail.',
      password: password ? undefined : 'Informe sua senha.',
    }
    setErrors(found)
    if (found.email || found.password) {
      document.getElementById(found.email ? 'email' : 'password')?.focus()
      return
    }
    setPending(true)
    const outcome = await login(email.trim(), password)
    if (outcome === 'ok') {
      navigate('/painel', { replace: true })
      return
    }
    setPending(false)
    setFormError(MESSAGES[outcome])
  }

  const border = (error?: string) => (error ? 'border-2 border-danger' : 'border border-ink-muted')

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-surface">
      <div className="relative flex min-h-75 flex-col justify-between overflow-hidden rounded-b-lg bg-brand p-6 text-on-brand">
        <span className="text-logo font-bold tracking-brand">Lastro</span>
        <svg aria-hidden="true" viewBox="0 0 216 72" width="216" height="72" className="absolute top-24 right-6 fill-gold">
          {[
            [84, 0], [56, 20], [112, 20], [28, 40], [84, 40], [140, 40], [0, 60], [56, 60], [112, 60], [168, 60],
          ].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="48" height="12" rx="6" />
          ))}
        </svg>
        <div className="flex flex-col gap-1">
          <h1 className="max-w-60 text-hero font-bold tracking-tight">Crédito com chão firme.</h1>
          <p className="text-body leading-5.5">Entre para ver sua proposta e seus cartões.</p>
        </div>
      </div>
      <form noValidate onSubmit={onSubmit} className="flex flex-1 flex-col gap-4 px-6 pt-8 pb-8">
        <div className="flex flex-col gap-1">
          <label htmlFor="email" className={LABEL}>
            E-mail
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'email-error' : undefined}
            className={`${INPUT} px-4 ${border(errors.email)}`}
          />
          {errors.email && <FieldError id="email-error">{errors.email}</FieldError>}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="password" className={LABEL}>
            Senha
          </label>
          <div className="relative flex">
            <input
              id="password"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? 'password-error' : undefined}
              className={`${INPUT} flex-1 pr-13 pl-4 ${border(errors.password)}`}
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute top-0 right-0 flex h-11 w-11 items-center justify-center text-ink-muted"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {show && <path d="M3 3l18 18" />}
              </svg>
            </button>
          </div>
          {errors.password && <FieldError id="password-error">{errors.password}</FieldError>}
        </div>
        {formError && (
          <p role="alert" className="text-label leading-4.5 font-medium text-danger">
            {formError}
          </p>
        )}
        <div className="mt-auto flex flex-col gap-4">
          <button
            type="submit"
            disabled={pending}
            className="h-12 rounded-md bg-brand text-body font-semibold text-on-brand disabled:opacity-60"
          >
            {pending ? 'Entrando…' : 'Entrar'}
          </button>
          <p className="text-center text-label leading-4.5 text-ink-muted">
            Ainda não tem conta?{' '}
            <Link to="/cadastro" className="inline-flex min-h-11 items-center font-semibold text-brand">
              Criar conta
            </Link>
          </p>
        </div>
      </form>
    </div>
  )
}
