import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests } from '../api/session'
import { AuthProvider } from '../auth/AuthProvider'
import { makeToken } from '../auth/testing.test-helper'
import PainelPage from './PainelPage'

const body = (extra: Record<string, unknown>) =>
  new Response(JSON.stringify({ proposalId: 'p-1', customerId: 'c-1', createdAt: '2026-01-01T00:00:00Z', ...extra }), { status: 200 })
const approved = (maxCards = 2, limitPerCard = 5000, extra = {}) => body({ status: 'Approved', maxCards, limitPerCard, ...extra })
const denied = () => body({ status: 'Denied', maxCards: 0, limitPerCard: 0 })
const cardsOk = () =>
  new Response(
    JSON.stringify({
      customerId: 'c-1',
      maxCards: 2,
      remainingCards: 0,
      limitPerCard: 5000,
      cards: [
        { maskedNumber: '**** **** **** 4821', expiry: '12/31', limit: 5000, status: 'Active' },
        { maskedNumber: '**** **** **** 1234', expiry: '12/31', limit: 5000, status: 'Active' },
      ],
    }),
    { status: 200 },
  )
const cardsOne = () =>
  new Response(
    JSON.stringify({
      customerId: 'c-1',
      maxCards: 2,
      remainingCards: 1,
      limitPerCard: 5000,
      cards: [{ maskedNumber: '**** **** **** 4821', expiry: '12/31', limit: 5000, status: 'Active' }],
    }),
    { status: 200 },
  )
const created = () => new Response(JSON.stringify({ maskedNumber: '**** **** **** 1234', expiry: '12/31', limit: 5000, status: 'Active' }), { status: 201 })
const conflict = () => new Response(JSON.stringify({ title: 'Conflict', status: 409 }), { status: 409 })
const serverError = () => new Response(null, { status: 500 })
const notFound = () => new Response(null, { status: 404 })
// Intl pt-BR puts a non-breaking space after R$.
const text = (el: HTMLElement) => el.textContent?.replace(/\u00a0/g, ' ')

describe('PainelPage', () => {
  let proposals: Array<() => Response>
  let fallback: () => Response
  let cards: Array<() => Response | Promise<Response>>
  let posts: Array<() => Response | Promise<Response>>
  let fetchMock: ReturnType<typeof vi.fn>
  let token: string

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    resetSessionForTests()
    token = makeToken({ sub: 'c-1', name: 'Ana Souza' })
    proposals = []
    cards = []
    posts = []
    fallback = notFound
    fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/v1/auth/refresh') return new Response(JSON.stringify({ accessToken: token, tokenType: 'Bearer', expiresIn: 900 }), { status: 200 })
      if (url.startsWith('/api/v1/propostas/')) return (proposals.shift() ?? fallback)()
      if (url.startsWith('/api/v1/cartoes/') && init?.method === 'POST') return (posts.shift() ?? serverError)()
      if (url.startsWith('/api/v1/cartoes/')) return (cards.shift() ?? notFound)()
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const proposalCalls = () => fetchMock.mock.calls.filter((c) => String(c[0]).startsWith('/api/v1/propostas/'))
  const cardCalls = () => fetchMock.mock.calls.filter((c) => String(c[0]).startsWith('/api/v1/cartoes/') && c[1]?.method !== 'POST')
  const postCalls = () => fetchMock.mock.calls.filter((c) => String(c[0]).startsWith('/api/v1/cartoes/') && c[1]?.method === 'POST')
  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  async function setup() {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(
      <MemoryRouter>
        <AuthProvider>
          <PainelPage />
        </AuthProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { level: 1 })
    return user
  }

  it('PainelPage_authenticated_greetsByFirstName', async () => {
    // Arrange // Act
    await setup()

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Olá, Ana' })).toBeInTheDocument()
  })

  it('PainelPage_tokenWithoutName_greetsWithOlaOnly', async () => {
    // Arrange
    token = makeToken({ sub: 'c-1' })

    // Act
    await setup()

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Olá' })).toBeInTheDocument()
  })

  it('PainelPage_proposalNotReady_showsAnalysisState', async () => {
    // Arrange // Act
    await setup()
    await advance(0)

    // Assert
    expect(screen.getByText('Em análise')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Estamos analisando seu pedido' })).toBeInTheDocument()
    expect(screen.getByText('Isso leva alguns segundos. Você pode ficar nesta tela, ela se atualiza sozinha.')).toBeInTheDocument()
    const steps = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(steps).toHaveLength(3)
    expect(steps[0]).toHaveTextContent('Cadastro recebido')
    expect(steps[1]).toHaveTextContent('Análise de crédito')
    expect(steps[2]).toHaveTextContent('Emissão do cartão')
    expect(steps[1]).toHaveAttribute('aria-current', 'step')
    expect(steps[0]).not.toHaveAttribute('aria-current')
    expect(steps[2]).not.toHaveAttribute('aria-current')
    expect(screen.getByText('Se aprovado, seu cartão aparece aqui')).toBeInTheDocument()
  })

  it('PainelPage_analysis_statusIsALiveRegion', async () => {
    // Arrange // Act
    await setup()
    await advance(0)

    // Assert
    const region = screen.getByRole('status')
    expect(region).toHaveTextContent('Em análise')
    expect(region).not.toContainElement(screen.getByRole('list'))
    expect(region).not.toContainElement(screen.getByRole('heading', { level: 2 }))
  })

  it('PainelPage_404Then200Approved_showsApprovedCopy', async () => {
    // Arrange
    proposals = [notFound, () => approved(2, 5000)]
    await setup()
    await advance(0)

    // Act
    await advance(1000)

    // Assert
    expect(screen.getByText('Crédito aprovado')).toBeInTheDocument()
    expect(text(screen.getByText(/Você pode ter até 2 cartões/))).toBe('Você pode ter até 2 cartões, cada um com limite de R$ 5.000,00.')
    expect(screen.queryByText('Em análise')).not.toBeInTheDocument()
    expect(screen.queryByText('Estamos analisando seu pedido')).not.toBeInTheDocument()
  })

  it('PainelPage_approvedWithOneCard_showsSingularCopy', async () => {
    // Arrange
    proposals = [() => approved(1, 1000)]

    // Act
    await setup()
    await advance(0)

    // Assert
    expect(text(screen.getByText(/Você tem 1 cartão/))).toBe('Você tem 1 cartão com limite de R$ 1.000,00.')
  })

  it('PainelPage_denied_showsDeniedCopy', async () => {
    // Arrange
    proposals = [denied]

    // Act
    await setup()
    await advance(0)

    // Assert
    expect(screen.getByText('Crédito não aprovado')).toBeInTheDocument()
    expect(screen.getByText('Não conseguimos aprovar seu crédito agora.')).toBeInTheDocument()
    expect(screen.queryByText('Seu crédito foi aprovado')).not.toBeInTheDocument()
  })

  it('PainelPage_approved_showsApprovalNewsAndHidesBadgeVisually', async () => {
    // Arrange
    proposals = [() => approved()]

    // Act
    await setup()
    await advance(0)

    // Assert
    expect(screen.getByRole('region', { name: 'Aviso' })).toHaveTextContent('Seu crédito foi aprovado')
    expect(screen.getByText('Crédito aprovado').closest('[role="status"]')).toHaveClass('sr-only')
  })

  it('PainelPage_closeApprovalNews_hidesNewsAndShowsBadge', async () => {
    // Arrange
    proposals = [() => approved()]
    await setup()
    await advance(0)

    // Act
    await userEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }))

    // Assert
    expect(screen.queryByText('Seu crédito foi aprovado')).not.toBeInTheDocument()
    expect(screen.getByText('Crédito aprovado').closest('[role="status"]')).not.toHaveClass('sr-only')
  })

  it('PainelPage_timeout_showsMessageAndRetryButtonThatFetchesAgain', async () => {
    // Arrange
    const user = await setup()
    await advance(0)
    await advance(10 * 60_000)
    expect(screen.getByText('Está demorando mais que o normal.')).toBeInTheDocument()
    expect(proposalCalls()).toHaveLength(10)
    proposals = [() => approved()]

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await advance(0)

    // Assert
    expect(proposalCalls()).toHaveLength(11)
    expect(screen.getByText('Crédito aprovado')).toBeInTheDocument()
  })

  it('PainelPage_approvedResponseWithScoreField_neverShowsScore', async () => {
    // Arrange
    proposals = [() => approved(2, 5000, { score: 734 })]

    // Act
    await setup()
    await advance(0)

    // Assert
    expect(screen.getByText('Crédito aprovado')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('734')
    expect(document.body).not.toHaveTextContent(/score/i)
  })

  it('PainelPage_approvedCardsNotIssued_showsIssuingPlaceholder', async () => {
    // Arrange
    proposals = [() => approved()]

    // Act
    await setup()
    await advance(0)

    // Assert
    expect(screen.getByText('Seus cartões estão sendo emitidos.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Seus cartões' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).not.toHaveTextContent('Seus cartões')
  })

  it('PainelPage_approvedThenCards200_showsOneCardPerCardWithHolderName', async () => {
    // Arrange
    proposals = [() => approved()]
    cards = [notFound, cardsOk]
    await setup()
    await advance(0)

    // Act
    await advance(1000)

    // Assert
    const list = screen.getByRole('list', { name: 'Seus cartões' })
    expect(within(list).getByRole('article', { name: 'Cartão de crédito final 4821' })).toHaveTextContent('Ana Souza')
    expect(within(list).getByRole('article', { name: 'Cartão de crédito final 1234' })).toHaveTextContent('Ana Souza')
    expect(within(list).getAllByRole('article')).toHaveLength(2)
    expect(screen.queryByText('Seus cartões estão sendo emitidos.')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).not.toContainElement(list)
  })

  it('PainelPage_denied_doesNotRequestCards', async () => {
    // Arrange
    proposals = [denied]

    // Act
    await setup()
    await advance(0)
    await advance(60_000)

    // Assert
    expect(cardCalls()).toHaveLength(0)
  })

  it('PainelPage_analysis_doesNotRequestCards', async () => {
    // Arrange // Act
    await setup()
    await advance(0)
    await advance(3000)

    // Assert
    expect(screen.getByText('Em análise')).toBeInTheDocument()
    expect(cardCalls()).toHaveLength(0)
  })

  it('PainelPage_cardsTimeout_showsMessageAndRetryThatFetchesCardsAgain', async () => {
    // Arrange
    proposals = [() => approved()]
    const user = await setup()
    await advance(0)
    await advance(10 * 60_000)
    expect(screen.getByText('Seus cartões estão demorando mais que o normal.')).toBeInTheDocument()
    expect(cardCalls()).toHaveLength(10)
    cards = [cardsOk]

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await advance(0)

    // Assert
    expect(cardCalls()).toHaveLength(11)
    expect(proposalCalls()).toHaveLength(1)
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  async function setupWithOneCard() {
    proposals = [() => approved()]
    cards = [cardsOne]
    const user = await setup()
    await advance(0)
    await advance(0)
    return user
  }
  const orderButton = () => screen.getByRole('button', { name: 'Pedir outro cartão' })

  it('PainelPage_remainingCards_showsOrderSlotAsButtonAfterIssuedCards', async () => {
    // Arrange // Act
    await setupWithOneCard()

    // Assert
    const items = within(screen.getByRole('list', { name: 'Seus cartões' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByRole('article')).toBeInTheDocument()
    const button = within(items[1]).getByRole('button', { name: 'Pedir outro cartão' })
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveTextContent('Pedir outro cartão')
    expect(button).toBeEnabled()
    expect(button.querySelector('svg')).not.toBeNull()
    expect(button).toHaveClass('aspect-card', 'rounded-lg', 'border-2', 'border-dashed')
  })

  it('PainelPage_noRemainingCards_doesNotShowOrderSlot', async () => {
    // Arrange
    proposals = [() => approved()]
    cards = [cardsOk]

    // Act
    await setup()
    await advance(0)
    await advance(0)

    // Assert
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Pedir outro cartão' })).not.toBeInTheDocument()
  })

  it('PainelPage_clickOrderSlot_postsToCartoesAndShowsPendingState', async () => {
    // Arrange
    const user = await setupWithOneCard()
    let release!: () => void
    posts = [() => new Promise<Response>((resolve) => (release = () => resolve(created())))]

    // Act
    await user.click(orderButton())

    // Assert
    expect(postCalls()).toHaveLength(1)
    expect(postCalls()[0][0]).toBe('/api/v1/cartoes/c-1')
    const pending = screen.getByRole('button', { name: 'Pedindo cartão…' })
    expect(pending).toHaveAttribute('aria-disabled', 'true')
    expect(pending).toHaveAttribute('aria-busy', 'true')
    cards = [cardsOk]
    release()
    await advance(0)
  })

  it('PainelPage_orderOk_refreshesListShowsNewCardAndHidesSlot', async () => {
    // Arrange
    const user = await setupWithOneCard()
    posts = [created]
    cards = [cardsOk]

    // Act
    await user.click(orderButton())
    await advance(0)

    // Assert
    expect(cardCalls()).toHaveLength(2)
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.getByRole('article', { name: 'Cartão de crédito final 1234' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pedir outro cartão' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('PainelPage_orderOk_slotStaysBusyAndIgnoresClicksUntilRefreshArrives', async () => {
    // Arrange
    const user = await setupWithOneCard()
    posts = [created]
    let release!: () => void
    cards = [() => new Promise<Response>((resolve) => (release = () => resolve(cardsOk())))]
    await user.click(orderButton())
    await advance(0)

    // Act
    await user.click(screen.getByRole('button', { name: 'Pedindo cartão…' }))

    // Assert
    expect(screen.getByRole('button', { name: 'Pedindo cartão…' })).toHaveAttribute('aria-disabled', 'true')
    expect(postCalls()).toHaveLength(1)
    release()
    await advance(0)
  })

  it('PainelPage_order409AndFailingRefresh_keepsCardsAndAlert', async () => {
    // Arrange
    const user = await setupWithOneCard()
    posts = [() => new Response('{}', { status: 409 })]
    cards = [() => new Response('{}', { status: 500 })]

    // Act
    await user.click(orderButton())
    await advance(0)

    // Assert
    expect(screen.getByRole('alert')).toHaveTextContent('Você já tem o máximo de cartões.')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(cardCalls()).toHaveLength(2)
  })

  it('PainelPage_orderOk_keepsCurrentListOnScreenWhileRefetching', async () => {
    // Arrange
    const user = await setupWithOneCard()
    posts = [created]
    let release!: () => void
    cards = [() => new Promise<Response>((resolve) => (release = () => resolve(cardsOk())))]

    // Act
    await user.click(orderButton())
    await advance(0)

    // Assert
    expect(screen.getByRole('article', { name: 'Cartão de crédito final 4821' })).toBeInTheDocument()
    expect(screen.queryByText('Seus cartões estão sendo emitidos.')).not.toBeInTheDocument()
    release()
    await advance(0)
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  it('PainelPage_order409_showsMaxMessageThenRefreshesAndHidesSlot', async () => {
    // Arrange
    const user = await setupWithOneCard()
    posts = [conflict]
    cards = [cardsOk]

    // Act
    await user.click(orderButton())
    await advance(0)

    // Assert
    expect(screen.getByRole('alert')).toHaveTextContent('Você já tem o máximo de cartões.')
    expect(cardCalls()).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Pedir outro cartão' })).not.toBeInTheDocument()
  })

  it.each([
    ['500', () => serverError()],
    ['network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('PainelPage_order%s_showsErrorMessageAndEnablesButtonAgain', async (_name, failure) => {
    // Arrange
    const user = await setupWithOneCard()
    posts = [failure]

    // Act
    await user.click(orderButton())
    await advance(0)

    // Assert
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível pedir o cartão agora. Tente de novo.')
    expect(orderButton()).toHaveAttribute('aria-disabled', 'false')
    expect(orderButton()).not.toHaveAttribute('aria-busy', 'true')
    expect(cardCalls()).toHaveLength(1)
  })

  it('PainelPage_orderErrorThenOk_canTryAgainAndSucceeds', async () => {
    // Arrange
    const user = await setupWithOneCard()
    posts = [serverError, created]
    await user.click(orderButton())
    await advance(0)
    cards = [cardsOk]

    // Act
    await user.click(orderButton())
    await advance(0)

    // Assert
    expect(postCalls()).toHaveLength(2)
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
