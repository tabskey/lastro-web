import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests } from '../api/session'
import { AuthProvider } from '../auth/AuthProvider'
import { makeToken } from '../auth/testing.test-helper'
import LoginPage from './LoginPage'

type Handler = () => Response | Promise<Response>

describe('LoginPage', () => {
  let routes: { login: Handler }
  let fetchMock: ReturnType<typeof vi.fn>
  const loginCalls = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/v1/auth/login')

  beforeEach(() => {
    resetSessionForTests()
    routes = {
      login: () =>
        new Response(JSON.stringify({ accessToken: makeToken({ sub: 'c-1', name: 'Maria' }), tokenType: 'Bearer', expiresIn: 900 }), {
          status: 200,
        }),
    }
    fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/v1/auth/refresh') return new Response(null, { status: 401 })
      if (url === '/api/v1/auth/login') return routes.login()
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function setup() {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/entrar']}>
        <AuthProvider>
          <Routes>
            <Route path="/entrar" element={<LoginPage />} />
            <Route path="/painel" element={<p>PAINEL-MARKER</p>} />
            <Route path="/cadastro" element={<p>CADASTRO-MARKER</p>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    return user
  }
  const submit = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Entrar' }))
  async function fill(user: ReturnType<typeof userEvent.setup>, email = 'maria@gmail.com', password = 'segredo') {
    await user.type(screen.getByLabelText('E-mail'), email)
    await user.type(screen.getByLabelText('Senha'), password)
  }

  it('LoginPage_render_showsHeroTextsFieldsAndCreateAccountLink', () => {
    // Arrange // Act
    setup()

    // Assert
    expect(screen.getByText('Lastro')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Crédito com chão firme.' })).toBeInTheDocument()
    expect(screen.getByText('Entre para ver sua proposta e seus cartões.')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/cadastro')
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
  })

  it('LoginPage_emptySubmit_showsBothErrorsNoRequestAndFocusesEmail', async () => {
    // Arrange
    const user = setup()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1)) // the provider's refresh
    fetchMock.mockClear()

    // Act
    await submit(user)

    // Assert
    const email = screen.getByLabelText('E-mail')
    const password = screen.getByLabelText('Senha')
    const emailMsg = screen.getByText('Informe seu e-mail.')
    const passwordMsg = screen.getByText('Informe sua senha.')
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email.getAttribute('aria-describedby')).toContain(emailMsg.id)
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(password.getAttribute('aria-describedby')).toContain(passwordMsg.id)
    expect(loginCalls()).toHaveLength(0)
    await waitFor(() => expect(email).toHaveFocus())
  })

  it('LoginPage_validCredentials_sendsTrimmedEmailExactPasswordAndGoesToPainel', async () => {
    // Arrange
    const user = setup()
    await fill(user, '  maria@gmail.com  ', ' segredo ')

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByText('PAINEL-MARKER')).toBeInTheDocument()
    expect(JSON.parse(loginCalls()[0][1].body)).toEqual({ email: 'maria@gmail.com', password: ' segredo ' })
  })

  it.each([
    [401, 'E-mail ou senha incorretos.'],
    [429, 'Muitas tentativas. Aguarde um minuto e tente de novo.'],
    [500, 'Não foi possível entrar agora. Tente de novo.'],
  ])('LoginPage_status%i_showsAlert', async (status, message) => {
    // Arrange
    routes.login = () => new Response(null, { status })
    const user = setup()
    await fill(user)

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByText('PAINEL-MARKER')).not.toBeInTheDocument()
  })

  it('LoginPage_pending_disablesButtonAndShowsEntrando', async () => {
    // Arrange
    routes.login = () => new Promise<Response>(() => {})
    const user = setup()
    await fill(user)

    // Act
    await submit(user)

    // Assert
    const button = await screen.findByRole('button', { name: 'Entrando…' })
    expect(button).toBeDisabled()
  })

  it('LoginPage_showPasswordToggle_switchesTypeAndName', async () => {
    // Arrange
    const user = setup()
    const input = screen.getByLabelText('Senha')
    expect(input).toHaveAttribute('type', 'password')

    // Act
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))

    // Assert
    expect(input).toHaveAttribute('type', 'text')
    const hide = screen.getByRole('button', { name: 'Ocultar senha' })
    expect(hide).not.toHaveAttribute('aria-pressed')
    await user.click(hide)
    expect(input).toHaveAttribute('type', 'password')
  })

  it('LoginPage_createAccountLink_goesToCadastro', async () => {
    // Arrange
    const user = setup()

    // Act
    await user.click(screen.getByRole('link', { name: 'Criar conta' }))

    // Assert
    expect(screen.getByText('CADASTRO-MARKER')).toBeInTheDocument()
  })

  it('LoginPage_failedLogin_logsNothingToConsole', async () => {
    // Arrange
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    routes.login = () => new Response(null, { status: 401 })
    const user = setup()
    await fill(user, 'maria@gmail.com', 'senha-secreta')

    // Act
    await submit(user)
    await screen.findByRole('alert')

    // Assert
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })
})
