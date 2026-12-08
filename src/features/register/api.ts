import { apiFetch } from '../../api/http'
import type { RegisterErrors } from './validation'

export type RegisterPayload = {
  name: string
  cpf: string
  email: string
  birthDate: string
  monthlyIncome: number
  password: string
}

export type RegisterResult =
  | { kind: 'created' }
  | { kind: 'invalid'; errors: RegisterErrors }
  | { kind: 'conflict' }
  | { kind: 'rate-limited'; retryAfter: number }
  | { kind: 'error' }

export async function registerCustomer(payload: RegisterPayload): Promise<RegisterResult> {
  try {
    const response = await apiFetch('/api/v1/clientes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (response.status === 201) return { kind: 'created' }
    if (response.status === 409) return { kind: 'conflict' }
    if (response.status === 429) {
      const seconds = Number(response.headers.get('Retry-After'))
      return { kind: 'rate-limited', retryAfter: Number.isFinite(seconds) && seconds > 0 ? seconds : 60 }
    }
    if (response.status === 400) {
      const body = (await response.json().catch(() => ({}))) as { errors?: Record<string, string[]> }
      const errors: Record<string, string> = {}
      for (const [field, messages] of Object.entries(body.errors ?? {})) {
        if (messages[0]) errors[field] = messages[0]
      }
      return { kind: 'invalid', errors }
    }
    return { kind: 'error' }
  } catch {
    return { kind: 'error' }
  }
}
