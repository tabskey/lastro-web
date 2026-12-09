import { act, renderHook } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests, setAccessToken } from '../../api/session'
import { usePolling } from './usePolling'

// null means "not ready, keep polling".
const parse = async (res: Response) => (res.ok ? ((await res.json()) as { v: number }) : null)
const ok = () => new Response(JSON.stringify({ v: 7 }), { status: 200 })
const notFound = () => new Response(null, { status: 404 })

describe('usePolling', () => {
  let responses: Array<() => Response>
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    resetSessionForTests()
    setAccessToken('tok-123')
    responses = []
    fetchMock = vi.fn(async () => (responses.shift() ?? notFound)())
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  it('usePolling_initial_isLoading', () => {
    // Arrange // Act
    const { result } = renderHook(() => usePolling('/x', parse))

    // Assert
    expect(result.current.state).toEqual({ kind: 'loading' })
  })

  it('usePolling_parsedOnFirstAttempt_isReadyWithValueAndFetchesOnce', async () => {
    // Arrange
    responses = [ok]

    // Act
    const { result } = renderHook(() => usePolling('/x', parse))
    await advance(0)
    await advance(60_000)

    // Assert
    expect(result.current.state).toEqual({ kind: 'ready', value: { v: 7 } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/x')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok-123')
  })

  it('usePolling_nullThenValue_isPendingThenReadyAfterFirstDelay', async () => {
    // Arrange
    responses = [notFound, ok]

    // Act
    const { result } = renderHook(() => usePolling('/x', parse))
    await advance(0)

    // Assert
    expect(result.current.state).toEqual({ kind: 'pending' })
    await advance(999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.state).toEqual({ kind: 'ready', value: { v: 7 } })
  })

  it('usePolling_neverReady_timesOutAfterMaxAttemptsAndStops', async () => {
    // Arrange
    const { result } = renderHook(() => usePolling('/x', parse, { delays: [10], maxAttempts: 3 }))

    // Act
    await advance(0)
    await advance(60_000)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.current.state).toEqual({ kind: 'timeout' })
  })

  it('usePolling_retryAfterTimeout_startsOverWithFreshBudget', async () => {
    // Arrange
    const { result } = renderHook(() => usePolling('/x', parse, { delays: [10], maxAttempts: 2 }))
    await advance(0)
    await advance(1000)
    expect(result.current.state).toEqual({ kind: 'timeout' })
    responses = [ok]

    // Act
    act(() => result.current.retry())
    await advance(0)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.current.state.kind).toBe('ready')
  })

  it('usePolling_nullUrl_isErrorAndDoesNotFetch', async () => {
    // Arrange // Act
    const { result } = renderHook(() => usePolling(null, parse))
    await advance(60_000)

    // Assert
    expect(result.current.state).toEqual({ kind: 'error' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('usePolling_unmountWhileWaiting_fetchesNothingMore', async () => {
    // Arrange
    const { unmount } = renderHook(() => usePolling('/x', parse))
    await advance(0)

    // Act
    unmount()
    await advance(60_000)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('usePolling_strictMode_runsASingleLoop', async () => {
    // Arrange
    const wrapper = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>

    // Act
    renderHook(() => usePolling('/x', parse), { wrapper })
    await advance(0)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await advance(1000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await advance(2000)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('usePolling_refreshWhenReady_keepsReadyValueWhileRefetchingThenUpdates', async () => {
    // Arrange
    responses = [ok]
    const { result } = renderHook(() => usePolling('/x', parse))
    await advance(0)
    let release!: () => void
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (release = () => resolve(new Response(JSON.stringify({ v: 8 }), { status: 200 })))),
    )

    // Act
    act(() => result.current.refresh())
    await advance(0)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.state).toEqual({ kind: 'ready', value: { v: 7 } })
    release()
    await advance(0)
    expect(result.current.state).toEqual({ kind: 'ready', value: { v: 8 } })
  })

  it('usePolling_refreshWhenReady_neverPassesThroughLoading', async () => {
    // Arrange
    responses = [ok, () => new Response(JSON.stringify({ v: 9 }), { status: 200 })]
    const seen: string[] = []
    const { result } = renderHook(() => {
      const r = usePolling('/x', parse)
      seen.push(r.state.kind)
      return r
    })
    await advance(0)
    seen.length = 0

    // Act
    act(() => result.current.refresh())
    await advance(0)

    // Assert
    expect(seen).not.toContain('loading')
    expect(seen).not.toContain('pending')
  })

  it('usePolling_refreshFailsWhenReady_keepsReadyValueAndStopsFetching', async () => {
    // Arrange
    responses = [ok, () => new Response('{}', { status: 500 })]
    const { result } = renderHook(() => usePolling('/x', parse))
    await advance(0)

    // Act
    act(() => result.current.refresh())
    await advance(0)
    await advance(60000)

    // Assert
    expect(result.current.state).toEqual({ kind: 'ready', value: { v: 7 } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
