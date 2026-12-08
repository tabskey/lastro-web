import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { login, refreshSession } from './auth'
import { getAccessToken, resetSessionForTests, setAccessToken } from './session'

const ok = (accessToken: string) =>
  new Response(JSON.stringify({ accessToken, tokenType: 'Bearer', expiresIn: 900 }), { status: 200 })

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

function setLocks(value: unknown) {
  Object.defineProperty(navigator, 'locks', { value, configurable: true, writable: true })
}

describe('refreshSession', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    resetSessionForTests()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    setLocks(undefined)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'locks')
  })

  it('refreshSession_status200_storesTokenAndReturnsTrue', async () => {
    // Arrange
    fetchMock.mockResolvedValue(ok('new-token'))

    // Act
    const result = await refreshSession()

    // Assert
    expect(result).toBe(true)
    expect(getAccessToken()).toBe('new-token')
  })

  it('refreshSession_call_sendsPostWithSameOriginCredentialsAndNoBody', async () => {
    // Arrange
    fetchMock.mockResolvedValue(ok('t'))

    // Act
    await refreshSession()

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/auth/refresh')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(init.body).toBeUndefined()
  })

  it('refreshSession_status401_clearsTokenAndReturnsFalse', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))

    // Act
    const result = await refreshSession()

    // Assert
    expect(result).toBe(false)
    expect(getAccessToken()).toBeNull()
  })

  it('refreshSession_status500_clearsTokenAndReturnsFalse', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }))

    // Act
    const result = await refreshSession()

    // Assert
    expect(result).toBe(false)
    expect(getAccessToken()).toBeNull()
  })

  it('refreshSession_networkError_returnsFalse', async () => {
    // Arrange
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    // Act
    const result = await refreshSession()

    // Assert
    expect(result).toBe(false)
  })

  it('refreshSession_twoConcurrentCalls_fetchesOnceAndBothResolveTrue', async () => {
    // Arrange
    const gate = deferred<Response>()
    fetchMock.mockReturnValue(gate.promise)

    // Act
    const a = refreshSession()
    const b = refreshSession()
    gate.resolve(ok('shared'))
    const results = await Promise.all([a, b])

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results).toEqual([true, true])
    expect(getAccessToken()).toBe('shared')
  })

  it('refreshSession_threeConcurrentThenSettledThenNewCall_secondFetchOnlyAfterSettle', async () => {
    // Arrange
    const gate = deferred<Response>()
    fetchMock.mockReturnValueOnce(gate.promise).mockResolvedValueOnce(ok('second'))

    // Act
    const first = [refreshSession(), refreshSession(), refreshSession()]
    const callsWhilePending = fetchMock.mock.calls.length
    gate.resolve(ok('first'))
    await Promise.all(first)
    const later = await refreshSession()

    // Assert
    expect(callsWhilePending).toBe(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(later).toBe(true)
    expect(getAccessToken()).toBe('second')
  })

  it('refreshSession_afterFailure_nextCallStartsNewFetch', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(ok('again'))

    // Act
    const first = await refreshSession()
    const second = await refreshSession()

    // Assert
    expect(first).toBe(false)
    expect(second).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('refreshSession_withNavigatorLocks_requestsLastroRefreshLockAndFetchesInsideCallback', async () => {
    // Arrange
    fetchMock.mockResolvedValue(ok('locked'))
    let fetchCallsBeforeCallback = -1
    const request = vi.fn(async (_name: string, cb: () => Promise<unknown>) => {
      fetchCallsBeforeCallback = fetchMock.mock.calls.length
      return cb()
    })
    setLocks({ request })

    // Act
    const result = await refreshSession()

    // Assert
    expect(fetchCallsBeforeCallback).toBe(0)
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0][0]).toBe('lastro-refresh')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(result).toBe(true)
    expect(getAccessToken()).toBe('locked')
  })

  it('refreshSession_withNavigatorLocksAndConcurrentCalls_requestsLockOnce', async () => {
    // Arrange
    const gate = deferred<Response>()
    fetchMock.mockReturnValue(gate.promise)
    const request = vi.fn(async (_name: string, cb: () => Promise<unknown>) => cb())
    setLocks({ request })

    // Act
    const a = refreshSession()
    const b = refreshSession()
    gate.resolve(ok('x'))
    await Promise.all([a, b])

    // Assert
    expect(request).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('refreshSession_withoutNavigatorLocks_stillRefreshes', async () => {
    // Arrange
    setLocks(undefined)
    fetchMock.mockResolvedValue(ok('nolocks'))

    // Act
    const result = await refreshSession()

    // Assert
    expect(result).toBe(true)
    expect(getAccessToken()).toBe('nolocks')
  })

  it('refreshSession_withNavigatorLocksPendingAndTwoCallers_oneLockRequestAndOneFetch', async () => {
    // Arrange
    const lockGate = deferred<void>()
    fetchMock.mockResolvedValue(ok('late'))
    const request = vi.fn(async (_name: string, cb: () => Promise<unknown>) => {
      await lockGate.promise
      return cb()
    })
    setLocks({ request })

    // Act
    const a = refreshSession()
    const b = refreshSession()
    lockGate.resolve()
    const results = await Promise.all([a, b])

    // Assert
    expect(request).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results).toEqual([true, true])
  })

  it('refreshSession_status200WithoutAccessToken_clearsTokenAndReturnsFalse', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ tokenType: 'Bearer' }), { status: 200 }))

    // Act
    const result = await refreshSession()

    // Assert
    expect(result).toBe(false)
    expect(getAccessToken()).toBeNull()
  })
})

describe('login', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    resetSessionForTests()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('login_status200_storesTokenAndReturnsOk', async () => {
    // Arrange
    fetchMock.mockResolvedValue(ok('login-token'))

    // Act
    const result = await login('a@b.com', 'senha-bem-longa')

    // Assert
    expect(result).toBe('ok')
    expect(getAccessToken()).toBe('login-token')
  })

  it('login_call_sendsJsonPostWithSameOriginCredentials', async () => {
    // Arrange
    fetchMock.mockResolvedValue(ok('t'))

    // Act
    await login('a@b.com', ' senha-bem-longa')

    // Assert
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/auth/login')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.com', password: ' senha-bem-longa' })
  })

  it.each([
    [401, 'invalid'],
    [429, 'rate-limited'],
    [500, 'error'],
    [400, 'error'],
  ])('login_status%i_returns%s', async (code, expected) => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status: code }))

    // Act
    const result = await login('a@b.com', 'x')

    // Assert
    expect(result).toBe(expected)
    expect(getAccessToken()).toBeNull()
  })

  it('login_networkError_returnsError', async () => {
    // Arrange
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    // Act
    const result = await login('a@b.com', 'x')

    // Assert
    expect(result).toBe('error')
  })
})
