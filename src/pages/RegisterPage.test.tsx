import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests } from '../api/session'
import { AuthProvider } from '../auth/AuthProvider'
import RegisterPage from './RegisterPage'

const PASSWORD = ' senha-bem-longa' // leading space must reach the server untouched

type Handler = (init: RequestInit) => Response | Promise<Response>

describe('RegisterPage', () => {
  let routes: { register?: Handler; login?: Handler }
  let fetchMock: ReturnType<typeof vi.fn>

  const registerCalls = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/v1/clientes')
  const loginCalls = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/v1/auth/login')

  beforeEach(() => {
    resetSessionForTests()
    routes = {
      register: () => new Response('{"id":"1"}', { status: 201 }),
      login: () => new Response(JSON.stringify({ accessToken: 't', tokenType: 'Bearer', expiresIn: 900 }), { status: 200 }),
    }
    fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
      if (url === '/api/v1/auth/refresh') return new Response(null, { status: 401 })
      if (url === '/api/v1/clientes' && init.method === 'POST') return routes.register!(init)
      if (url === '/api/v1/auth/login' && init.method === 'POST') return routes.login!(init)
      throw new Error(`unexpected fetch ${init.method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function setup(now?: () => Date) {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/cadastro']}>
        <AuthProvider>
          <Routes>
            <Route path="/cadastro" element={<RegisterPage now={now} />} />
            <Route path="/painel" element={<p>PAINEL-MARKER</p>} />
            <Route path="/entrar" element={<p>ENTRAR-MARKER</p>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    return user
  }

  async function fillValid(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Nome completo'), 'Maria Silva')
    await user.type(screen.getByLabelText('CPF'), '52998224725')
    await user.type(screen.getByLabelText('E-mail'), 'maria@gmail.com')
    await user.type(screen.getByLabelText('Nascimento'), '15031990')
    await user.type(screen.getByLabelText('Renda mensal'), '3.500,50')
    await user.type(screen.getByLabelText('Senha'), PASSWORD)
  }

  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Criar conta' }))

  it('RegisterPage_render_showsHeadingSubtitleFieldsAndLoginLink', () => {
    // Arrange // Act
    setup()

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Abra sua conta' })).toBeInTheDocument()
    expect(screen.getByText('Leva dois minutos. A análise de crédito sai em seguida.')).toBeInTheDocument()
    for (const label of ['Nome completo', 'CPF', 'E-mail', 'Nascimento', 'Renda mensal', 'Senha']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar')
  })

  it('RegisterPage_emptySubmit_showsErrorsMakesNoRequestAndFocusesFirstField', async () => {
    // Arrange
    const user = setup()

    // Act
    await submit(user)

    // Assert
    expect(screen.getByText('Informe seu nome.')).toBeInTheDocument()
    expect(screen.getByText('CPF inválido.')).toBeInTheDocument()
    expect(screen.getByText('E-mail inválido.')).toBeInTheDocument()
    expect(screen.getByText('Data inválida.')).toBeInTheDocument()
    expect(screen.getByText('Informe uma renda válida.')).toBeInTheDocument()
    expect(screen.getByText('Senha deve ter no mínimo 15 caracteres.')).toBeInTheDocument()
    expect(registerCalls()).toHaveLength(0)
    expect(loginCalls()).toHaveLength(0)
    await waitFor(() => expect(screen.getByLabelText('Nome completo')).toHaveFocus())
  })

  it('RegisterPage_invalidCpf_marksFieldInvalidAndLinksMessageViaAriaDescribedby', async () => {
    // Arrange
    const user = setup()
    await fillValid(user)
    await user.clear(screen.getByLabelText('CPF'))
    await user.type(screen.getByLabelText('CPF'), '11111111111')

    // Act
    await submit(user)

    // Assert
    const cpf = screen.getByLabelText('CPF')
    const message = screen.getByText('CPF inválido.')
    expect(cpf).toHaveAttribute('aria-invalid', 'true')
    expect(message.id).not.toBe('')
    expect(cpf.getAttribute('aria-describedby')).toContain(message.id)
    expect(screen.getByLabelText('Nome completo')).not.toHaveAttribute('aria-invalid', 'true')
    expect(registerCalls()).toHaveLength(0)
    expect(loginCalls()).toHaveLength(0)
    await waitFor(() => expect(cpf).toHaveFocus())
  })

  it('RegisterPage_underageBirthDate_showsAdultMessageWithoutRequest', async () => {
    // Arrange
    const user = setup()
    await fillValid(user)
    await user.clear(screen.getByLabelText('Nascimento'))
    await user.type(screen.getByLabelText('Nascimento'), '01012099')

    // Act
    await submit(user)

    // Assert
    expect(screen.getByText('É necessário ter 18 anos ou mais.')).toBeInTheDocument()
    expect(registerCalls()).toHaveLength(0)
    expect(loginCalls()).toHaveLength(0)
  })

  it('RegisterPage_validSubmit_sendsExactPayload', async () => {
    // Arrange
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    await waitFor(() => expect(registerCalls()).toHaveLength(1))
    const init = registerCalls()[0][1] as RequestInit
    expect(JSON.parse(init.body as string)).toEqual({
      name: 'Maria Silva',
      cpf: '52998224725',
      email: 'maria@gmail.com',
      birthDate: '1990-03-15',
      monthlyIncome: 3500.5,
      password: PASSWORD,
    })
  })

  it('RegisterPage_createdThenLoginOk_loginsWithTypedCredentialsAndGoesToPainel', async () => {
    // Arrange
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByText('PAINEL-MARKER')).toBeInTheDocument()
    const loginCall = fetchMock.mock.calls.find((c) => c[0] === '/api/v1/auth/login')!
    expect(JSON.parse((loginCall[1] as RequestInit).body as string)).toEqual({
      email: 'maria@gmail.com',
      password: PASSWORD,
    })
  })

  it('RegisterPage_createdThenLogin401_goesToEntrar', async () => {
    // Arrange
    routes.login = () => new Response(null, { status: 401 })
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByText('ENTRAR-MARKER')).toBeInTheDocument()
  })

  it('RegisterPage_server400WithPasswordError_showsServerMessageUnderPassword', async () => {
    // Arrange
    routes.register = () =>
      new Response(JSON.stringify({ errors: { password: ['Senha comprometida.'] } }), { status: 400 })
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    const message = await screen.findByText('Senha comprometida.')
    const field = screen.getByLabelText('Senha')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field.getAttribute('aria-describedby')).toContain(message.id)
    expect(screen.queryByText('PAINEL-MARKER')).not.toBeInTheDocument()
  })

  it('RegisterPage_server409_showsFormAlert', async () => {
    // Arrange
    routes.register = () => new Response(null, { status: 409 })
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('CPF ou e-mail já cadastrado.')
  })

  it('RegisterPage_server429WithRetryAfter30_showsSecondsInAlert', async () => {
    // Arrange
    routes.register = () => new Response(null, { status: 429, headers: { 'Retry-After': '30' } })
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em 30 segundos.')
  })

  it('RegisterPage_server500_showsGenericAlertAndReenablesButton', async () => {
    // Arrange
    routes.register = () => new Response(null, { status: 500 })
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível criar sua conta agora. Tente de novo.')
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeEnabled()
  })

  it('RegisterPage_requestPending_disablesButtonAndShowsProgressLabel', async () => {
    // Arrange
    let release!: (r: Response) => void
    routes.register = () => new Promise<Response>((r) => (release = r))
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    const button = await screen.findByRole('button', { name: 'Criando conta…' })
    expect(button).toBeDisabled()
    release(new Response(null, { status: 500 }))
    expect(await screen.findByRole('button', { name: 'Criar conta' })).toBeEnabled()
  })

  it('RegisterPage_typingCpfAndDate_appliesMasksAsTheUserTypes', async () => {
    // Arrange
    const user = setup()

    // Act
    await user.type(screen.getByLabelText('CPF'), '52998224725')
    await user.type(screen.getByLabelText('Nascimento'), '15031990')

    // Assert
    expect(screen.getByLabelText('CPF')).toHaveValue('529.982.247-25')
    expect(screen.getByLabelText('Nascimento')).toHaveValue('15/03/1990')
  })

  it('RegisterPage_fullSubmit_neverLogsPasswordOrCpfToConsole', async () => {
    // Arrange
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    )
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)
    await screen.findByText('PAINEL-MARKER')

    // Assert
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls))
    expect(logged).not.toContain('senha-bem-longa')
    expect(logged).not.toContain('52998224725')
    expect(logged).not.toContain('529.982.247-25')
  })

  it('RegisterPage_incomeBlur_rewritesFieldAsBrlCurrency', async () => {
    // Arrange
    const user = setup()
    const input = screen.getByLabelText('Renda mensal')

    // Act
    await user.type(input, '3500.5')
    await user.tab()

    // Assert
    expect((input as HTMLInputElement).value.replace(/\s/g, ' ')).toBe('R$ 3.500,50')
  })

  it('RegisterPage_incomeBlurWithInvalidText_leavesTextAsIs', async () => {
    // Arrange
    const user = setup()
    const input = screen.getByLabelText('Renda mensal')

    // Act
    await user.type(input, 'abc')
    await user.tab()

    // Assert
    expect(input).toHaveValue('abc')
  })

  it.each([
    ['empty errors', {}],
    ['only an unknown key', { errors: { foo: ['x'] } }],
  ])('RegisterPage_server400With%s_showsGenericFormAlert', async (_name, body) => {
    // Arrange
    routes.register = () => new Response(JSON.stringify(body), { status: 400 })
    const user = setup()
    await fillValid(user)

    // Act
    await submit(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível criar sua conta agora. Tente de novo.')
  })

  it.each([
    ['15/06/2008', true],
    ['16/06/2008', false],
  ])('RegisterPage_injectedNowBirth%s_adultAccepted%s', async (birth, accepted) => {
    // Arrange
    const user = setup(() => new Date(2026, 5, 15))
    await fillValid(user)
    await user.clear(screen.getByLabelText('Nascimento'))
    await user.type(screen.getByLabelText('Nascimento'), birth.replaceAll('/', ''))

    // Act
    await submit(user)

    // Assert
    expect(screen.queryByText('É necessário ter 18 anos ou mais.') === null).toBe(accepted)
  })

  it('RegisterPage_passwordField_hintIsItsDescription', () => {
    // Arrange // Act
    setup()

    // Assert
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('Mínimo de 15 caracteres. Espaços contam.')
  })

  it('RegisterPage_passwordWithError_describedByHintAndError', async () => {
    // Arrange
    const user = setup()

    // Act
    await submit(user)

    // Assert
    const field = screen.getByLabelText('Senha')
    expect(field.getAttribute('aria-describedby')).toBe('password-hint password-error')
  })

  it('RegisterPage_typingInInvalidField_clearsItsError', async () => {
    // Arrange
    const user = setup()
    await fillValid(user)
    await user.clear(screen.getByLabelText('CPF'))
    await user.type(screen.getByLabelText('CPF'), '11111111111')
    await submit(user)
    const cpf = screen.getByLabelText('CPF')

    // Act
    await user.type(cpf, '1')

    // Assert
    expect(screen.queryByText('CPF inválido.')).not.toBeInTheDocument()
    expect(cpf).not.toHaveAttribute('aria-invalid')
  })
})
