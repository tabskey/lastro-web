import { apiFetch } from '../../api/http'

export async function requestCard(customerId: string): Promise<'ok' | 'max' | 'error'> {
  try {
    const res = await apiFetch('/api/v1/cartoes/' + encodeURIComponent(customerId), { method: 'POST' })
    return res.status === 201 ? 'ok' : res.status === 409 ? 'max' : 'error'
  } catch {
    return 'error'
  }
}
