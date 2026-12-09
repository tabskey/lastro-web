import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests, setAccessToken } from '../../api/session'
import { requestCard } from './requestCard'

describe('requestCard', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    resetSessionForTests()
    setAccessToken('tok-123')
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('requestCard_201_returnsOk', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{}', { status: 201 }))

    // Act
    const result = await requestCard('c-1')

    // Assert
    expect(result).toBe('ok')
  })

  it('requestCard_409_returnsMax', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{}', { status: 409 }))

    // Act
    const result = await requestCard('c-1')

    // Assert
    expect(result).toBe('max')
  })

  it.each([404, 500, 200])('requestCard_status%i_returnsError', async (status) => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status }))

    // Act
    const result = await requestCard('c-1')

    // Assert
    expect(result).toBe('error')
  })

  it('requestCard_networkFailure_returnsError', async () => {
    // Arrange
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    // Act
    const result = await requestCard('c-1')

    // Assert
    expect(result).toBe('error')
  })

  it('requestCard_call_postsToEncodedUrlWithBearerTokenAndNoBody', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{}', { status: 201 }))

    // Act
    await requestCard('c/1 x')

    // Assert
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/cartoes/c%2F1%20x')
    expect(init?.method).toBe('POST')
    expect(init?.body ?? null).toBeNull()
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok-123')
  })
})
