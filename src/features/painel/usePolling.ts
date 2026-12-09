import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from '../../api/http'

export type PollingState<T> =
  | { kind: 'loading' }
  | { kind: 'pending' }
  | { kind: 'ready'; value: T }
  | { kind: 'timeout' }
  | { kind: 'error' }

export type PollingOptions = { delays?: number[]; maxAttempts?: number }

const DEFAULT_DELAYS = [1000, 2000, 4000, 8000, 10000]

// Polls url until parse returns a value; non-ok, network failure, parse throw or null all mean "not ready yet".
export function usePolling<T>(
  url: string | null,
  parse: (res: Response) => Promise<T | null>,
  { delays = DEFAULT_DELAYS, maxAttempts = 10 }: PollingOptions = {},
) {
  const [polled, setPolled] = useState<PollingState<T>>({ kind: 'loading' })
  const [run, setRun] = useState(0)
  const delaysKey = delays.join(',')
  const parseRef = useRef(parse)
  const polledRef = useRef(polled)
  const keepRef = useRef(false)

  useEffect(() => {
    parseRef.current = parse
    polledRef.current = polled
  })

  useEffect(() => {
    if (!url) return
    const keep = keepRef.current // a failed refresh leaves the ready value alone
    keepRef.current = false
    const waits = delaysKey.split(',').map(Number)
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>

    const attempt = async (n: number) => {
      let value: T | null = null
      try {
        const res = await apiFetch(url)
        if (res.ok) value = await parseRef.current(res)
      } catch {
        // Network or parse failure: keep polling.
      }
      if (cancelled) return
      if (value !== null) return setPolled({ kind: 'ready', value })
      if (keep) return
      if (n >= maxAttempts) return setPolled({ kind: 'timeout' })
      setPolled({ kind: 'pending' })
      timer = setTimeout(() => void attempt(n + 1), waits[Math.min(n - 1, waits.length - 1)])
    }

    // Retry and refresh are user-triggered: fetch now instead of after the first-load delay.
    if (run > 0) void attempt(1)
    else timer = setTimeout(() => void attempt(1), 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, delaysKey, maxAttempts, run])

  const retry = useCallback(() => {
    keepRef.current = false
    setPolled({ kind: 'loading' })
    setRun((r) => r + 1)
  }, [])

  // Refetch keeping the current state until the new value arrives.
  const refresh = useCallback(() => {
    keepRef.current = polledRef.current.kind === 'ready'
    setRun((r) => r + 1)
  }, [])

  return { state: url ? polled : ({ kind: 'error' } as PollingState<T>), retry, refresh }
}
