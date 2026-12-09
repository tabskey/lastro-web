import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests, setAccessToken } from '../../api/session'
import { useCards } from './useCards'

const cardsBody = () =>
  new Response(
    JSON.stringify({
      customerId: 'c-1',
      maxCards: 2,
      remainingCards: 0,
      limitPerCard: 5000,
      cards: [
        { maskedNumber: '**** **** **** 4821', expiry: '12/31', limit: 5000, status: 'Active' },
        { maskedNumber: '**** **** **** 1234', expiry: '01/32', limit: 5000, status: 'Active' },
      ],
    }),
    { status: 200 },
  )
const bodyWith = (cards: unknown[]) => () =>
  new Response(JSON.stringify({ customerId: 'c-1', maxCards: 2, limitPerCard: 5000, cards }), { status: 200 })
const notFound = () => new Response(null, { status: 404 })

describe('useCards', () => {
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

  it('useCards_disabled_isIdleAndDoesNotFetch', async () => {
    // Arrange // Act
    const { result } = renderHook(() => useCards('c-1', false))
    await advance(60_000)

    // Assert
    expect(result.current.state).toEqual({ kind: 'idle' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('useCards_enabledWith200_isReadyWithLast4LimitsAndCards', async () => {
    // Arrange
    responses = [cardsBody]

    // Act
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Assert
    expect(result.current.state).toEqual({
      kind: 'ready',
      value: {
        maxCards: 2,
        remainingCards: 0,
        limitPerCard: 5000,
        cards: [
          { last4: '4821', expiry: '12/31', limit: 5000, status: 'Active' },
          { last4: '1234', expiry: '01/32', limit: 5000, status: 'Active' },
        ],
      },
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('useCards_404Then200_isPendingThenReadyAt1000ms', async () => {
    // Arrange
    responses = [notFound, cardsBody]

    // Act
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Assert
    expect(result.current.state).toEqual({ kind: 'pending' })
    await advance(999)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.state.kind).toBe('ready')
  })

  it.each([
    ['500', () => new Response(null, { status: 500 })],
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('useCards_%s_keepsPolling', async (_name, failure) => {
    // Arrange
    fetchMock.mockImplementationOnce(async () => failure())
    responses = [cardsBody]

    // Act
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Assert
    expect(result.current.state).toEqual({ kind: 'pending' })
    await advance(1000)
    expect(result.current.state.kind).toBe('ready')
  })

  it('useCards_always404_timesOutAfterTenAttemptsAndStops', async () => {
    // Arrange
    const { result } = renderHook(() => useCards('c-1', true))

    // Act
    await advance(0)
    await advance(10 * 60_000)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(10)
    expect(result.current.state).toEqual({ kind: 'timeout' })
    await advance(60 * 60_000)
    expect(fetchMock).toHaveBeenCalledTimes(10)
  })

  it('useCards_request_hitsEncodedCartoesUrlWithBearerToken', async () => {
    // Arrange // Act
    renderHook(() => useCards('c/1 x', true))
    await advance(0)

    // Assert
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/cartoes/c%2F1%20x')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok-123')
  })

  it('useCards_enabledToggledFalseToTrue_startsPolling', async () => {
    // Arrange
    responses = [cardsBody]
    const { result, rerender } = renderHook(({ enabled }) => useCards('c-1', enabled), { initialProps: { enabled: false } })
    await advance(5000)
    expect(fetchMock).not.toHaveBeenCalled()

    // Act
    rerender({ enabled: true })
    await advance(0)

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(result.current.state.kind).toBe('ready')
  })

  it('useCards_trailingWhitespaceInMaskedNumber_stillExtractsLast4', async () => {
    // Arrange
    responses = [bodyWith([{ maskedNumber: '**** **** **** 4821 ', expiry: '12/31', limit: 5000, status: 'Active' }])]

    // Act
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Assert
    expect(result.current.state).toMatchObject({ kind: 'ready', value: { cards: [{ last4: '4821' }] } })
  })

  it('useCards_oneMalformedCard_isSkippedAndOtherIsShown', async () => {
    // Arrange
    responses = [
      bodyWith([
        { expiry: '12/31', limit: 5000, status: 'Active' },
        { maskedNumber: '**** **** **** 1234', expiry: '01/32', limit: 5000, status: 'Active' },
      ]),
    ]

    // Act
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Assert
    expect(result.current.state).toMatchObject({ kind: 'ready', value: { cards: [{ last4: '1234' }] } })
  })

  it('useCards_emptyCardsThen200_keepsPollingThenReady', async () => {
    // Arrange
    responses = [bodyWith([]), cardsBody]

    // Act
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Assert
    expect(result.current.state).toEqual({ kind: 'pending' })
    await advance(1000)
    expect(result.current.state.kind).toBe('ready')
  })

  it.each([
    ['one remaining', { remainingCards: 1 }, 1],
    ['field missing', {}, 0],
  ])('useCards_%s_parsesRemainingCards', async (_name, extra, expected) => {
    // Arrange
    responses = [
      () =>
        new Response(
          JSON.stringify({
            customerId: 'c-1',
            maxCards: 2,
            limitPerCard: 5000,
            ...extra,
            cards: [{ maskedNumber: '**** **** **** 4821', expiry: '12/31', limit: 5000, status: 'Active' }],
          }),
          { status: 200 },
        ),
    ]

    // Act
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Assert
    expect(result.current.state).toMatchObject({ kind: 'ready', value: { remainingCards: expected } })
  })

  it('useCards_refresh_refetchesKeepingReadyValueAndShowsNewCards', async () => {
    // Arrange
    responses = [bodyWith([{ maskedNumber: '**** **** **** 4821', expiry: '12/31', limit: 5000, status: 'Active' }]), cardsBody]
    const { result } = renderHook(() => useCards('c-1', true))
    await advance(0)

    // Act
    act(() => result.current.refresh())

    // Assert
    expect(result.current.state).toMatchObject({ kind: 'ready', value: { cards: [{ last4: '4821' }] } })
    await advance(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.state).toMatchObject({ kind: 'ready', value: { cards: [{ last4: '4821' }, { last4: '1234' }] } })
  })
})
