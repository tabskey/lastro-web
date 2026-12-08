import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { resetSessionForTests } from './api/session'
import App from './App'
import { AuthProvider } from './auth/AuthProvider'
import { makeToken } from './auth/testing.test-helper'

const TOKEN = makeToken({ sub: 'c-1', name: 'Maria' })

// App owns <Routes> but not the router: main.tsx supplies BrowserRouter + AuthProvider, tests supply them too.
const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )

describe('App', () => {
  let refresh: () => Response | Promise<Response>
  let fetchMock: ReturnType<typeof vi.fn>
  const anonymous = () => {
    refresh = () => new Response(null, { status: 401 })
  }
  const authenticated = () => {
    refresh = () => new Response(JSON.stringify({ accessToken: TOKEN, tokenType: 'Bearer', expiresIn: 900 }), { status: 200 })
  }

  beforeEach(() => {
    resetSessionForTests()
    anonymous()
    fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/v1/auth/refresh') return refresh()
      if (url === '/api/v1/auth/logout') return new Response(null, { status: 204 })
      if (url.startsWith('/api/v1/propostas/')) return new Response(null, { status: 404 })
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  const loginHeading = () => screen.findByRole('heading', { level: 1, name: 'Crédito com chão firme.' })

  it('App_anonymousRoot_showsLoginPage', async () => {
    // Arrange // Act
    renderApp('/')

    // Assert
    expect(await loginHeading()).toBeInTheDocument()
  })

  it('App_anonymousPainel_redirectsToLoginPage', async () => {
    // Arrange // Act
    renderApp('/painel')

    // Assert
    expect(await loginHeading()).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Olá, Maria' })).not.toBeInTheDocument()
  })

  it('App_entrarPath_hasNoHeaderBanner', async () => {
    // Arrange // Act
    renderApp('/entrar')

    // Assert
    await loginHeading()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
  })

  it('App_cadastroPath_showsHeaderWithProductNameAndThemeToggle', async () => {
    // Arrange // Act
    renderApp('/cadastro')

    // Assert
    const header = await screen.findByRole('banner')
    expect(within(header).getByText('Lastro')).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: /^Usar tema (escuro|claro)$/ })).toBeInTheDocument()
    expect(within(header).queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Abra sua conta' })).toBeInTheDocument()
  })

  it('App_authenticatedRoot_goesToPainel', async () => {
    // Arrange
    authenticated()

    // Act
    renderApp('/')

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Olá, Maria' })).toBeInTheDocument()
  })

  it.each(['/entrar', '/cadastro'])('App_authenticated%s_redirectsToPainel', async (path) => {
    // Arrange
    authenticated()

    // Act
    renderApp(path)

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Olá, Maria' })).toBeInTheDocument()
  })

  it('App_authenticatedPainel_headerShowsSairThatLogsOutAndGoesToLogin', async () => {
    // Arrange
    authenticated()
    const user = userEvent.setup()
    renderApp('/painel')
    const header = await screen.findByRole('banner')

    // Act
    await user.click(await within(header).findByRole('button', { name: 'Sair' }))

    // Assert
    expect(await loginHeading()).toBeInTheDocument()
    expect(fetchMock.mock.calls.some((c) => c[0] === '/api/v1/auth/logout' && c[1]?.method === 'POST')).toBe(true)
  })

  it('App_refreshPending_painelShowsCarregandoStatus', async () => {
    // Arrange
    refresh = () => new Promise<Response>(() => {})

    // Act
    renderApp('/painel')

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…')
    expect(screen.queryByRole('heading', { name: 'Olá, Maria' })).not.toBeInTheDocument()
  })

  it.each(['/entrar', '/cadastro'])('App_refreshPending%s_showsCarregandoUntilRefreshResolves', async (path) => {
    // Arrange
    let resolve!: (r: Response) => void
    refresh = () => new Promise<Response>((r) => (resolve = r))

    // Act
    renderApp(path)

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…')
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument()
    resolve(new Response(null, { status: 401 }))
    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('App_toggleClick_flipsNameAndAppliesDarkClassWithoutAriaPressed', async () => {
    // Arrange
    const user = userEvent.setup()
    renderApp('/cadastro')

    // Act
    await user.click(await screen.findByRole('button', { name: 'Usar tema escuro' }))

    // Assert
    const button = screen.getByRole('button', { name: 'Usar tema claro' })
    expect(button).not.toHaveAttribute('aria-pressed')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('App_cadastroPath_hasMainLandmark', async () => {
    // Arrange // Act
    renderApp('/cadastro')

    // Assert
    await waitFor(() => expect(screen.getByRole('main')).toBeInTheDocument())
  })
})
