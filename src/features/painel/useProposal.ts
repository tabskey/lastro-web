import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../../api/http'

export type ProposalState =
  | { kind: 'loading' }
  | { kind: 'analysis' }
  | { kind: 'approved'; maxCards: number; limitPerCard: number }
  | { kind: 'denied' }
  | { kind: 'timeout' }
  | { kind: 'error' }

type Options = { delays?: number[]; maxAttempts?: number }

const DEFAULT_DELAYS = [1000, 2000, 4000, 8000, 10000]

// Polls until the proposal is decided; any non-200 or network failure counts as "still in analysis".
export function useProposal(customerId: string | null, { delays = DEFAULT_DELAYS, maxAttempts = 10 }: Options = {}) {
  const [polled, setPolled] = useState<ProposalState>({ kind: 'loading' })
  const [run, setRun] = useState(0)
  const delaysKey = delays.join(',')

  useEffect(() => {
    if (!customerId) return
    const waits = delaysKey.split(',').map(Number)
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>

    const attempt = async (n: number) => {
      let next: ProposalState = { kind: 'analysis' }
      try {
        const res = await apiFetch('/api/v1/propostas/' + encodeURIComponent(customerId))
        if (res.ok) {
          const body = await res.json()
          if (body.status === 'Approved') next = { kind: 'approved', maxCards: body.maxCards, limitPerCard: body.limitPerCard }
          else if (body.status === 'Denied') next = { kind: 'denied' }
        }
      } catch {
        // Network or parse failure: keep polling.
      }
      if (cancelled) return
      if (next.kind !== 'analysis') return setPolled(next)
      if (n >= maxAttempts) return setPolled({ kind: 'timeout' })
      setPolled(next)
      timer = setTimeout(() => void attempt(n + 1), waits[Math.min(n - 1, waits.length - 1)])
    }

    timer = setTimeout(() => void attempt(1), 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [customerId, delaysKey, maxAttempts, run])

  const retry = useCallback(() => {
    setPolled({ kind: 'loading' })
    setRun((r) => r + 1)
  }, [])

  return { state: customerId ? polled : ({ kind: 'error' } as ProposalState), retry }
}
