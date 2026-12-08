import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from './App'

// App owns <Routes> but not the router: main.tsx supplies BrowserRouter, tests supply MemoryRouter.
const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

describe('App', () => {
  beforeEach(() => {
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

  it('App_Render_HeaderShowsProductNameAndThemeToggle', () => {
    // Arrange
    // Act
    renderApp()

    // Assert
    const header = screen.getByRole('banner')
    expect(within(header).getByText('Lastro')).toBeInTheDocument()
    expect(
      within(header).getByRole('button', {
        name: /^Usar tema (escuro|claro)$/,
      }),
    ).toBeInTheDocument()
  })

  it('App_RootPath_RedirectsToRegisterPage', () => {
    // Arrange
    // Act
    renderApp('/')

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Abra sua conta' })).toBeInTheDocument()
  })

  it('App_PainelPath_ShowsPlaceholderHeading', () => {
    // Arrange
    // Act
    renderApp('/painel')

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Seu painel' })).toBeInTheDocument()
  })

  it('App_EntrarPath_ShowsLoginPlaceholderHeading', () => {
    // Arrange
    // Act
    renderApp('/entrar')

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Entre na sua conta' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/cadastro')
  })

  it('App_ToggleClick_FlipsNameAndAppliesDarkClassWithoutAriaPressed', async () => {
    // Arrange
    renderApp()

    // Act
    await userEvent.click(
      screen.getByRole('button', { name: 'Usar tema escuro' }),
    )

    // Assert
    const button = screen.getByRole('button', { name: 'Usar tema claro' })
    expect(button).not.toHaveAttribute('aria-pressed')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('App_Render_HasMainLandmark', () => {
    // Arrange
    // Act
    renderApp()

    // Assert
    expect(screen.getByRole('main')).toBeInTheDocument()
  })
})
