import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { registerCustomer } from '../features/register/api'
import { maskCpf, maskDate } from '../features/register/format'
import {
  parseBirthDate,
  parseIncome,
  validateRegister,
  type RegisterErrors,
  type RegisterForm,
} from '../features/register/validation'

const EMPTY: RegisterForm = { name: '', cpf: '', email: '', birthDate: '', monthlyIncome: '', password: '' }
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const ORDER: (keyof RegisterForm)[] = ['name', 'cpf', 'email', 'birthDate', 'monthlyIncome', 'password']

type FieldProps = {
  id: keyof RegisterForm
  label: string
  value: string
  error?: string
  onChange: (e: ChangeEvent<HTMLInputElement>) => void
  type?: string
  inputMode?: 'numeric' | 'decimal'
  autoComplete?: string
  placeholder?: string
  onBlur?: () => void
  hint?: string
  mono?: boolean
}

function Field({ id, label, error, hint, mono, ...input }: FieldProps) {
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ')
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-label leading-4.5 font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`h-11 min-w-0 rounded-md bg-surface-raised text-body text-ink placeholder:text-ink-muted ${
          mono ? 'font-mono font-medium' : ''
        } ${error ? 'border-2 border-danger px-3.75' : 'border border-ink-muted px-4'}`}
        {...input}
      />
      {hint && (
        <span id={hintId} className="text-label leading-4.5 text-ink-muted">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className="flex items-center gap-1.5 text-label leading-4.5 font-medium text-danger">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16h.01" />
          </svg>
          {error}
        </span>
      )}
    </div>
  )
}

export default function RegisterPage({ now = () => new Date() }: { now?: () => Date }) {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [form, setForm] = useState<RegisterForm>(EMPTY)
  const [errors, setErrors] = useState<RegisterErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const focus = (id?: keyof RegisterForm) => id && document.getElementById(id)?.focus()

  const bind = (id: keyof RegisterForm, transform: (v: string) => string = (v) => v) => ({
    id,
    value: form[id],
    error: errors[id],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      setForm({ ...form, [id]: transform(e.target.value) })
      setErrors((prev) => ({ ...prev, [id]: undefined }))
    },
  })

  function formatIncome() {
    const income = parseIncome(form.monthlyIncome)
    if (income !== null) setForm({ ...form, monthlyIncome: BRL.format(income) })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    const found = validateRegister(form, now())
    setErrors(found)
    if (Object.keys(found).length) {
      focus(ORDER.find((f) => found[f]))
      return
    }
    const email = form.email.trim()
    setPending(true)
    const result = await registerCustomer({
      name: form.name.trim(),
      cpf: form.cpf.replace(/\D/g, ''),
      email,
      birthDate: parseBirthDate(form.birthDate)!,
      monthlyIncome: parseIncome(form.monthlyIncome)!,
      password: form.password,
    })
    if (result.kind === 'created') {
      navigate((await login(email, form.password)) === 'ok' ? '/painel' : '/entrar')
      return
    }
    setPending(false)
    if (result.kind === 'invalid') {
      const first = ORDER.find((f) => result.errors[f])
      if (first) {
        setErrors(result.errors)
        focus(first)
      } else setFormError('Não foi possível criar sua conta agora. Tente de novo.')
    } else if (result.kind === 'conflict') setFormError('CPF ou e-mail já cadastrado.')
    else if (result.kind === 'rate-limited')
      setFormError(`Muitas tentativas. Tente de novo em ${result.retryAfter} segundos.`)
    else setFormError('Não foi possível criar sua conta agora. Tente de novo.')
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8 font-bold">Abra sua conta</h1>
        <p className="text-body leading-5.5 text-ink-muted">Leva dois minutos. A análise de crédito sai em seguida.</p>
      </div>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
        <Field {...bind('name')} label="Nome completo" autoComplete="name" placeholder="Como está no seu documento" />
        <Field {...bind('cpf', maskCpf)} label="CPF" mono inputMode="numeric" placeholder="000.000.000-00" />
        <Field {...bind('email')} label="E-mail" type="email" autoComplete="email" placeholder="voce@email.com" />
        <div className="grid grid-cols-2 gap-3">
          <Field {...bind('birthDate', maskDate)} label="Nascimento" inputMode="numeric" autoComplete="bday" placeholder="dd/mm/aaaa" />
          <Field {...bind('monthlyIncome')} onBlur={formatIncome} label="Renda mensal" inputMode="decimal" placeholder="R$ 0,00" />
        </div>
        <Field {...bind('password')} label="Senha" hint="Mínimo de 15 caracteres. Espaços contam." type="password" autoComplete="new-password" />
        {formError && (
          <p role="alert" className="text-label leading-4.5 font-medium text-danger">
            {formError}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="mt-3 h-12 rounded-md bg-brand text-body font-semibold text-on-brand disabled:opacity-60"
        >
          {pending ? 'Criando conta…' : 'Criar conta'}
        </button>
      </form>
      <p className="text-center text-label leading-4.5 text-ink-muted">
        Já tem conta?{' '}
        <Link to="/entrar" className="inline-flex min-h-11 items-center font-semibold text-brand">
          Entrar
        </Link>
      </p>
    </div>
  )
}
