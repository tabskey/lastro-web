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

  useEffect(() => {
    parseRef.current = parse
  })

  useEffect(() => {
    if (!url) return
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
      if (n >= maxAttempts) return setPolled({ kind: 'timeout' })
      setPolled({ kind: 'pending' })
      timer = setTimeout(() => void attempt(n + 1), waits[Math.min(n - 1, waits.length - 1)])
    }

    timer = setTimeout(() => void attempt(1), 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, delaysKey, maxAttempts, run])

  const retry = useCallback(() => {
    setPolled({ kind: 'loading' })
    setRun((r) => r + 1)
  }, [])

  return { state: url ? polled : ({ kind: 'error' } as PollingState<T>), retry }
}
