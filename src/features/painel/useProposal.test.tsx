import { act, renderHook } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests, setAccessToken } from '../../api/session'
import { useProposal } from './useProposal'

const approved = (maxCards = 2, limitPerCard = 5000) =>
  new Response(
    JSON.stringify({ proposalId: 'p-1', customerId: 'c-1', status: 'Approved', maxCards, limitPerCard, createdAt: '2026-01-01T00:00:00Z' }),
    { status: 200 },
  )
const denied = () =>
  new Response(
    JSON.stringify({ proposalId: 'p-1', customerId: 'c-1', status: 'Denied', maxCards: 0, limitPerCard: 0, createdAt: '2026-01-01T00:00:00Z' }),
    { status: 200 },
  )
const notFound = () => new Response(null, { status: 404 })

describe('useProposal', () => {
  let responses: Array<() => Response | Promise<Response>>
  let fallback: () => Response | Promise<Response>
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    resetSessionForTests()
    setAccessToken('tok-123')
    responses = []
    fallback = notFound
    fetchMock = vi.fn(async () => (responses.shift() ?? fallback)())
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  it('useProposal_approvedOnFirstAttempt_returnsApprovedWithLimitsAndFetchesOnce', async () => {
    // Arrange
    responses = [() => approved(2, 5000)]

    // Act
    const { result } = renderHook(() => useProposal('c-1'))
    await advance(0)
    await advance(60_000)

    // Assert
    expect(result.current.state).toEqual({ kind: 'approved', maxCards: 2, limitPerCard: 5000 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('useProposal_denied_returnsDeniedAndStopsPolling', async () => {
    // Arrange
    responses = [denied]

    // Act
    const { result } = renderHook(() => useProposal('c-1'))
    await advance(0)
    await advance(60_000)

    // Assert
    expect(result.current.state).toEqual({ kind: 'denied' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('useProposal_initial_isLoading', () => {
    // Arrange // Act
    const { result } = renderHook(() => useProposal('c-1'))

    // Assert
    expect(result.current.state).toEqual({ kind: 'loading' })
  })

  it('useProposal_404Then404Then200_pollsAt1000And2000msThenApproved', async () => {
    // Arrange
    responses = [notFound, notFound, () => approved(1, 1000)]

    // Act
    const { result } = renderHook(() => useProposal('c-1'))
    await advance(0)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(result.current.state).toEqual({ kind: 'analysis' })
    await advance(999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await advance(1999)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.current.state).toEqual({ kind: 'approved', maxCards: 1, limitPerCard: 1000 })
  })

  it('useProposal_customDelaysShorterThanAttempts_repeatsLastDelay', async () => {
    // Arrange
    renderHook(() => useProposal('c-1', { delays: [10, 20], maxAttempts: 10 }))

    // Act
    await advance(0) // attempt 1
    await advance(10) // attempt 2
    await advance(20) // attempt 3
    await advance(20) // attempt 4 (last delay repeats)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('useProposal_always404_timesOutAfterTenAttemptsAndStopsFetching', async () => {
    // Arrange
    const { result } = renderHook(() => useProposal('c-1'))

    // Act
    await advance(0)
    await advance(10 * 60_000)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(10)
    expect(result.current.state).toEqual({ kind: 'timeout' })
    await advance(60 * 60_000)
    expect(fetchMock).toHaveBeenCalledTimes(10)
  })

  it('useProposal_defaultBackoff_usesDelaysAndRepeatsLast10000', async () => {
    // Arrange
    renderHook(() => useProposal('c-1'))

    // Act / Assert: attempt n+1 happens after delays[min(n-1, 4)]
    await advance(0)
    const steps = [1000, 2000, 4000, 8000, 10000, 10000, 10000, 10000, 10000]
    for (const [i, ms] of steps.entries()) {
      await advance(ms - 1)
      expect(fetchMock).toHaveBeenCalledTimes(i + 1)
      await advance(1)
      expect(fetchMock).toHaveBeenCalledTimes(i + 2)
    }
  })

  it.each([
    ['500', () => new Response(null, { status: 500 })],
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('useProposal_%s_keepsPollingAsAnalysis', async (_name, failure) => {
    // Arrange
    responses = [failure, () => approved()]

    // Act
    const { result } = renderHook(() => useProposal('c-1'))
    await advance(0)

    // Assert
    expect(result.current.state).toEqual({ kind: 'analysis' })
    await advance(1000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.state.kind).toBe('approved')
  })

  it('useProposal_retryAfterTimeout_startsOverImmediately', async () => {
    // Arrange
    const { result } = renderHook(() => useProposal('c-1', { delays: [10], maxAttempts: 2 }))
    await advance(0)
    await advance(1000)
    expect(result.current.state).toEqual({ kind: 'timeout' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    responses = [() => approved()]

    // Act
    act(() => result.current.retry())
    await advance(0)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.current.state.kind).toBe('approved')
  })

  it('useProposal_retryAfterTimeout_resetsAttemptCount', async () => {
    // Arrange
    const { result } = renderHook(() => useProposal('c-1', { delays: [10], maxAttempts: 2 }))
    await advance(0)
    await advance(1000)

    // Act
    act(() => result.current.retry())
    await advance(0)
    await advance(1000)

    // Assert: a fresh budget of 2 attempts, then timeout again
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(result.current.state).toEqual({ kind: 'timeout' })
  })

  it('useProposal_unmountWhileWaiting_fetchesNothingMore', async () => {
    // Arrange
    const { unmount } = renderHook(() => useProposal('c-1'))
    await advance(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Act
    unmount()
    await advance(60_000)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('useProposal_unmountWhileRequestInFlight_doesNotSetStateOrPollAgain', async () => {
    // Arrange
    let resolve!: (r: Response) => void
    responses = [() => new Promise<Response>((r) => (resolve = r))]
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = renderHook(() => useProposal('c-1'))
    await advance(0)

    // Act
    unmount()
    await act(async () => resolve(notFound()))
    await advance(60_000)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('useProposal_strictMode_runsASingleLoopWithOneFetchPerAttempt', async () => {
    // Arrange
    const wrapper = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>

    // Act
    renderHook(() => useProposal('c-1'), { wrapper })
    await advance(0)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await advance(1000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await advance(2000)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('useProposal_nullCustomerId_returnsErrorAndDoesNotFetch', async () => {
    // Arrange // Act
    const { result } = renderHook(() => useProposal(null))
    await advance(60_000)

    // Assert
    expect(result.current.state).toEqual({ kind: 'error' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('useProposal_request_hitsEncodedPropostasUrlWithBearerToken', async () => {
    // Arrange // Act
    renderHook(() => useProposal('c/1 x'))
    await advance(0)

    // Assert
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/propostas/c%2F1%20x')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok-123')
  })
})
