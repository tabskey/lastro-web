import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { notifySessionExpired, resetSessionForTests, getAccessToken } from '../api/session'
import { AuthProvider, useAuth } from './AuthProvider'
import { makeToken } from './testing.test-helper'

const TOKEN = makeToken({ sub: 'c-1', name: 'José Silva' })
const ok = (accessToken = TOKEN) =>
  new Response(JSON.stringify({ accessToken, tokenType: 'Bearer', expiresIn: 900 }), { status: 200 })

function Probe() {
  const { status, customer, login, logout } = useAuth()
  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="customer">{customer ? `${customer.id}|${customer.name}` : 'none'}</p>
      <button onClick={() => void login('a@b.com', 'x')}>do-login</button>
      <button onClick={() => void logout()}>do-logout</button>
    </div>
  )
}
const Where = () => <p data-testid="where">{useLocation().pathname}</p>

describe('AuthProvider', () => {
  let routes: { refresh: () => Response | Promise<Response>; login: () => Response; logout: () => Response | Promise<Response> }
  let fetchMock: ReturnType<typeof vi.fn>
  const callsTo = (url: string) => fetchMock.mock.calls.filter((c) => c[0] === url)

  beforeEach(() => {
    resetSessionForTests()
    routes = {
      refresh: () => ok(),
      login: () => ok(),
      logout: () => new Response(null, { status: 204 }),
    }
    fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/v1/auth/refresh') return routes.refresh()
      if (url === '/api/v1/auth/login') return routes.login()
      if (url === '/api/v1/auth/logout') return routes.logout()
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const setup = (strict = false) => {
    const tree = (
      <MemoryRouter initialEntries={['/painel']}>
        <AuthProvider>
          <Probe />
          <Routes>
            <Route path="*" element={<Where />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    )
    render(strict ? <StrictMode>{tree}</StrictMode> : tree)
    return userEvent.setup()
  }
  const status = () => screen.getByTestId('status')

  it('AuthProvider_refreshOk_becomesAuthenticatedWithCustomerFromToken', async () => {
    // Arrange // Act
    setup()

    // Assert
    expect(status()).toHaveTextContent('loading')
    await waitFor(() => expect(status()).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('customer')).toHaveTextContent('c-1|José Silva')
  })

  it('AuthProvider_tokenWithoutClaims_isAuthenticatedWithNullCustomer', async () => {
    // Arrange
    routes.refresh = () => ok(makeToken({}))

    // Act
    setup()

    // Assert
    await waitFor(() => expect(status()).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('customer')).toHaveTextContent('none')
  })

  it('AuthProvider_refresh401_becomesAnonymous', async () => {
    // Arrange
    routes.refresh = () => new Response(null, { status: 401 })

    // Act
    setup()

    // Assert
    await waitFor(() => expect(status()).toHaveTextContent('anonymous'))
    expect(screen.getByTestId('customer')).toHaveTextContent('none')
  })

  it('AuthProvider_strictMode_refreshesExactlyOnce', async () => {
    // Arrange // Act
    setup(true)

    // Assert
    await waitFor(() => expect(status()).toHaveTextContent('authenticated'))
    expect(callsTo('/api/v1/auth/refresh')).toHaveLength(1)
  })

  it('AuthProvider_loginOk_becomesAuthenticated', async () => {
    // Arrange
    routes.refresh = () => new Response(null, { status: 401 })
    const user = setup()
    await waitFor(() => expect(status()).toHaveTextContent('anonymous'))

    // Act
    await user.click(screen.getByRole('button', { name: 'do-login' }))

    // Assert
    await waitFor(() => expect(status()).toHaveTextContent('authenticated'))
    expect(screen.getByTestId('customer')).toHaveTextContent('c-1|José Silva')
  })

  it('AuthProvider_logout_postsWithCredentialsThenAnonymousAndGoesToEntrar', async () => {
    // Arrange
    const user = setup()
    await waitFor(() => expect(status()).toHaveTextContent('authenticated'))

    // Act
    await user.click(screen.getByRole('button', { name: 'do-logout' }))

    // Assert
    await waitFor(() => {
      expect(status()).toHaveTextContent('anonymous')
      expect(screen.getByTestId('where')).toHaveTextContent('/entrar')
      expect(getAccessToken()).toBeNull()
      expect(screen.getByTestId('customer')).toHaveTextContent('none')
    })
    const [call] = callsTo('/api/v1/auth/logout')
    expect(call[1]).toMatchObject({ method: 'POST', credentials: 'same-origin' })
  })

  it('AuthProvider_logoutFetchRejects_stillCompletesLocally', async () => {
    // Arrange
    routes.logout = () => Promise.reject(new TypeError('network down'))
    const user = setup()
    await waitFor(() => expect(status()).toHaveTextContent('authenticated'))

    // Act
    await user.click(screen.getByRole('button', { name: 'do-logout' }))

    // Assert
    await waitFor(() => {
      expect(status()).toHaveTextContent('anonymous')
      expect(screen.getByTestId('where')).toHaveTextContent('/entrar')
      expect(getAccessToken()).toBeNull()
    })
  })

  it('AuthProvider_sessionExpired_becomesAnonymousAndGoesToEntrar', async () => {
    // Arrange
    setup()
    await waitFor(() => expect(status()).toHaveTextContent('authenticated'))

    // Act
    notifySessionExpired()

    // Assert
    await waitFor(() => {
      expect(status()).toHaveTextContent('anonymous')
      expect(screen.getByTestId('customer')).toHaveTextContent('none')
      expect(screen.getByTestId('where')).toHaveTextContent('/entrar')
    })
  })
})
