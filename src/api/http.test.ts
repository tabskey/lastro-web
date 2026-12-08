import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { apiFetch } from './http'
import { getAccessToken, onSessionExpired, resetSessionForTests, setAccessToken } from './session'

const REFRESH = '/api/v1/auth/refresh'
const DATA = '/api/v1/cartoes/1'

const status = (s: number) => new Response(null, { status: s })
const refreshOk = (accessToken: string) =>
  new Response(JSON.stringify({ accessToken, tokenType: 'Bearer', expiresIn: 900 }), { status: 200 })

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

const authHeader = (call: unknown[]) =>
  new Headers((call[1] as RequestInit | undefined)?.headers).get('Authorization')

describe('apiFetch', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let expired: Mock<() => void>

  const callsTo = (path: string) => fetchMock.mock.calls.filter((c) => c[0] === path)

  beforeEach(() => {
    resetSessionForTests()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    Reflect.deleteProperty(navigator, 'locks')
    expired = vi.fn<() => void>()
    onSessionExpired(expired)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('apiFetch_withToken_addsBearerHeader', async () => {
    // Arrange
    setAccessToken('tok')
    fetchMock.mockResolvedValue(status(200))

    // Act
    await apiFetch(DATA)

    // Assert
    expect(authHeader(fetchMock.mock.calls[0])).toBe('Bearer tok')
  })

  it('apiFetch_withoutToken_sendsNoAuthorizationHeader', async () => {
    // Arrange
    fetchMock.mockResolvedValue(status(200))

    // Act
    await apiFetch(DATA)

    // Assert
    expect(authHeader(fetchMock.mock.calls[0])).toBeNull()
  })

  it.each([
    ['plain object', { 'Content-Type': 'application/json' }],
    ['Headers instance', new Headers({ 'Content-Type': 'application/json' })],
    ['array of pairs', [['Content-Type', 'application/json']]],
  ] as Array<[string, HeadersInit]>)('apiFetch_callerHeadersAs%s_keepsContentType', async (_label, callerHeaders) => {
    // Arrange
    setAccessToken('tok')
    fetchMock.mockResolvedValue(status(200))

    // Act
    await apiFetch(DATA, { method: 'POST', headers: callerHeaders, body: '{}' })

    // Assert
    const init = fetchMock.mock.calls[0][1] as RequestInit
    const headers = new Headers(init.headers)
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(headers.get('Authorization')).toBe('Bearer tok')
    expect(init.method).toBe('POST')
  })

  it('apiFetch_status401ThenRefreshOk_retriesOnceWithNewTokenAndReturns200', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockImplementation(async (path: string) => {
      if (path === REFRESH) return refreshOk('new')
      return fetchMock.mock.calls.filter((c) => c[0] === DATA).length === 1 ? status(401) : status(200)
    })

    // Act
    const response = await apiFetch(DATA)

    // Assert
    expect(response.status).toBe(200)
    expect(callsTo(REFRESH)).toHaveLength(1)
    const dataCalls = callsTo(DATA)
    expect(dataCalls).toHaveLength(2)
    expect(authHeader(dataCalls[0])).toBe('Bearer old')
    expect(authHeader(dataCalls[1])).toBe('Bearer new')
    expect(expired).not.toHaveBeenCalled()
  })

  it('apiFetch_status401AndRefreshFails_notifiesExpiredOnceReturns401WithoutRetry', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockImplementation(async () => status(401))

    // Act
    const response = await apiFetch(DATA)

    // Assert
    expect(response.status).toBe(401)
    expect(expired).toHaveBeenCalledTimes(1)
    expect(callsTo(DATA)).toHaveLength(1)
    expect(getAccessToken()).toBeNull()
  })

  it('apiFetch_retryAlso401_notifiesExpiredAndDoesNotLoop', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockImplementation(async (path: string) => (path === REFRESH ? refreshOk('new') : status(401)))

    // Act
    const response = await apiFetch(DATA)

    // Assert
    expect(response.status).toBe(401)
    expect(callsTo(DATA)).toHaveLength(2)
    expect(callsTo(REFRESH)).toHaveLength(1)
    expect(expired).toHaveBeenCalledTimes(1)
    expect(getAccessToken()).toBeNull()
  })

  it('apiFetch_threeConcurrentRequestsAll401AndRefreshFails_notifiesExpiredOnce', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockImplementation(async () => status(401))

    // Act
    await Promise.all([apiFetch('/api/v1/a'), apiFetch('/api/v1/b'), apiFetch('/api/v1/c')])

    // Assert
    expect(callsTo(REFRESH)).toHaveLength(1)
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('apiFetch_expiryAfterNewToken_notifiesAgain', async () => {
    // Arrange
    setAccessToken('old')
    fetchMock.mockImplementation(async () => status(401))
    await apiFetch(DATA)

    // Act
    setAccessToken('fresh')
    await apiFetch(DATA)

    // Assert
    expect(expired).toHaveBeenCalledTimes(2)
  })

  it('apiFetch_tokenChangedWhileRequestInFlight_retriesWithCurrentTokenWithoutRefresh', async () => {
    // Arrange
    setAccessToken('old')
    const gate = deferred<Response>()
    fetchMock.mockImplementationOnce(() => gate.promise).mockResolvedValue(status(200))

    // Act
    const pending = apiFetch(DATA)
    setAccessToken('rotated')
    gate.resolve(status(401))
    const response = await pending

    // Assert
    expect(response.status).toBe(200)
    expect(callsTo(REFRESH)).toHaveLength(0)
    expect(authHeader(callsTo(DATA)[1])).toBe('Bearer rotated')
  })

  it('apiFetch_threeConcurrentRequestsAll401_singleRefreshThenThreeRetries', async () => {
    // Arrange
    setAccessToken('old')
    const seen = new Map<string, number>()
    let releaseRefresh!: () => void
    const refreshGate = new Promise<void>((r) => (releaseRefresh = r))
    fetchMock.mockImplementation(async (path: string) => {
      if (path === REFRESH) {
        await refreshGate
        return refreshOk('new')
      }
      const n = (seen.get(path) ?? 0) + 1
      seen.set(path, n)
      return n === 1 ? status(401) : status(200)
    })

    // Act
    const pending = [apiFetch('/api/v1/a'), apiFetch('/api/v1/b'), apiFetch('/api/v1/c')]
    await vi.waitFor(() => expect(callsTo(REFRESH).length).toBeGreaterThan(0))
    releaseRefresh()
    const responses = await Promise.all(pending)

    // Assert
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200])
    expect(callsTo(REFRESH)).toHaveLength(1)
    for (const p of ['/api/v1/a', '/api/v1/b', '/api/v1/c']) {
      const calls = callsTo(p)
      expect(calls).toHaveLength(2)
      expect(authHeader(calls[1])).toBe('Bearer new')
    }
  })

  it('apiFetch_authPath401_returnedAsIsWithoutRefreshOrNotification', async () => {
    // Arrange
    fetchMock.mockResolvedValue(status(401))

    // Act
    const response = await apiFetch('/api/v1/auth/login', { method: 'POST', body: '{}' })

    // Assert
    expect(response.status).toBe(401)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(expired).not.toHaveBeenCalled()
  })

  it.each([404, 500])('apiFetch_status%i_passesThroughUntouched', async (code) => {
    // Arrange
    fetchMock.mockResolvedValue(status(code))

    // Act
    const response = await apiFetch(DATA)

    // Assert
    expect(response.status).toBe(code)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(expired).not.toHaveBeenCalled()
  })
})
