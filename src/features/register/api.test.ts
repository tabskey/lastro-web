import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests } from '../../api/session'
import { registerCustomer } from './api'

const payload = {
  name: 'Maria Silva',
  cpf: '52998224725',
  email: 'maria@gmail.com',
  birthDate: '1990-03-15',
  monthlyIncome: 3500.5,
  password: ' senha-bem-longa',
}

describe('registerCustomer', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    resetSessionForTests()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('registerCustomer_call_postsJsonPayloadToClientes', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{"id":"1"}', { status: 201 }))

    // Act
    await registerCustomer(payload)

    // Assert
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/clientes')
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual(payload)
  })

  it('registerCustomer_status201_returnsCreated', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{"id":"1"}', { status: 201 }))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'created' })
  })

  it('registerCustomer_status400WithErrors_returnsFirstMessagePerField', async () => {
    // Arrange
    const body = { title: 'x', errors: { password: ['curta', 'outra'], cpf: ['CPF inválido.'] } }
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 400 }))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'invalid', errors: { password: 'curta', cpf: 'CPF inválido.' } })
  })

  it('registerCustomer_status400WithoutErrors_returnsInvalidWithEmptyMap', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{}', { status: 400 }))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'invalid', errors: {} })
  })

  it('registerCustomer_status409_returnsConflict', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status: 409 }))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'conflict' })
  })

  it('registerCustomer_status429WithRetryAfter_returnsSeconds', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '30' } }))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'rate-limited', retryAfter: 30 })
  })

  it.each([[undefined], ['abc']])('registerCustomer_status429RetryAfter%s_defaultsTo60', async (value) => {
    // Arrange
    const headers = value ? { 'Retry-After': value } : undefined
    fetchMock.mockResolvedValue(new Response(null, { status: 429, headers }))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'rate-limited', retryAfter: 60 })
  })

  it('registerCustomer_status500_returnsError', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'error' })
  })

  it('registerCustomer_networkError_returnsError', async () => {
    // Arrange
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    // Act
    const result = await registerCustomer(payload)

    // Assert
    expect(result).toEqual({ kind: 'error' })
  })
})
