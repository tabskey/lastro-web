import { useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import CreditCard from '../components/CreditCard'
import { requestCard } from '../features/painel/requestCard'
import { useCards } from '../features/painel/useCards'
import { useProposal } from '../features/painel/useProposal'

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const icon = (path: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
)
const CHECK = 'M5 12.5l4.5 4.5L19 7.5'
const CROSS = 'M6 6l12 12M18 6L6 18'
const CLOCK = 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'

function Badge({ tone, label, path }: { tone: 'gold' | 'success' | 'danger'; label: string; path: string }) {
  const style = {
    gold: 'border-gold text-ink [&_svg]:text-gold',
    success: 'border-success text-success',
    danger: 'border-danger text-danger',
  }[tone]
  return (
    <span className={`inline-flex h-7 w-fit items-center gap-1.5 rounded-sm border px-2.5 text-label font-semibold ${style}`}>
      {icon(path)}
      {label}
    </span>
  )
}

const STEPS = ['Cadastro recebido', 'Análise de crédito', 'Emissão do cartão']

function Steps() {
  return (
    <ol className="flex flex-col gap-4">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === 1 ? 'step' : undefined} className={`flex items-center gap-3 text-body ${i === 1 ? 'font-semibold' : i === 2 ? 'text-ink-muted' : ''}`}>
          <span
            aria-hidden="true"
            className={`flex h-7 w-7 items-center justify-center rounded-full ${i === 0 ? 'bg-success text-on-brand' : i === 1 ? 'border-2 border-gold' : 'border-2 border-ink-muted'}`}
          >
            {i === 0 ? icon(CHECK) : i === 1 ? <span className="h-2.5 w-2.5 rounded-full bg-gold" /> : null}
          </span>
          {label}
        </li>
      ))}
    </ol>
  )
}

const PLACEHOLDER_BOX = 'flex aspect-card flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-ink-muted p-6 text-center text-ink-muted'

function CardPlaceholder({ text = 'Se aprovado, seu cartão aparece aqui' }: { text?: string }) {
  return (
    <div className={PLACEHOLDER_BOX}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
      </svg>
      <p className="text-label font-medium">{text}</p>
    </div>
  )
}

function ApprovedNews({ onClose }: { onClose: () => void }) {
  return (
    <section aria-label="Aviso" className="relative flex items-center gap-4 rounded-md border border-success bg-surface-raised py-4 pr-13 pl-4">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="32" height="32" className="shrink-0 text-gold" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21l5-12 7 7-12 5z" />
        <path d="M14 3v2M19 5l-1.5 1.5M21 10h-2M11 6.5c1-1 1-2.5 0-3.5M17.5 13c1-1 2.5-1 3.5 0" />
      </svg>
      <div className="flex flex-col gap-0.5">
        <p className="text-body font-semibold">Seu crédito foi aprovado</p>
        <p className="text-label text-ink-muted">Confira abaixo seu limite e seus cartões.</p>
      </div>
      <button type="button" onClick={onClose} aria-label="Fechar aviso" className="absolute top-0 right-0 flex h-11 w-11 items-center justify-center text-ink-muted">
        {icon(CROSS)}
      </button>
    </section>
  )
}

function Status({ state, retry, newsOpen }: { state: ReturnType<typeof useProposal>['state']; retry: () => void; newsOpen: boolean }) {
  // Only the short summary is a live region; the details below it are not announced on every change.
  let summary: ReactNode = null
  let details: ReactNode = null
  switch (state.kind) {
    case 'loading':
      summary = <p className="text-body">Carregando…</p>
      break
    case 'analysis':
      summary = <Badge tone="gold" label="Em análise" path={CLOCK} />
      details = (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg leading-6.5 font-semibold">Estamos analisando seu pedido</h2>
            <p className="text-body text-ink-muted">Isso leva alguns segundos. Você pode ficar nesta tela, ela se atualiza sozinha.</p>
          </div>
          <Steps />
        </>
      )
      break
    case 'approved':
      summary = <Badge tone="success" label="Crédito aprovado" path={CHECK} />
      details = (
        <p className="text-body text-ink-muted">
          {state.maxCards === 1 ? 'Você tem 1 cartão com' : `Você pode ter até ${state.maxCards} cartões, cada um com`} limite de {brl.format(state.limitPerCard)}.
        </p>
      )
      break
    case 'denied':
      summary = <Badge tone="danger" label="Crédito não aprovado" path={CROSS} />
      details = <p className="text-body text-ink-muted">Não conseguimos aprovar seu crédito agora.</p>
      break
    case 'timeout':
      summary = <p className="text-body">Está demorando mais que o normal.</p>
      details = (
        <button type="button" onClick={retry} className="h-11 w-fit rounded-md bg-brand px-4 text-body font-semibold text-on-brand">
          Tentar de novo
        </button>
      )
      break
    case 'error':
      summary = <p className="text-body">Não foi possível carregar sua proposta agora.</p>
      break
  }
  return (
    <>
      <div className="flex flex-col gap-5 rounded-md border border-line bg-surface-raised p-6">
        {/* The approval news above already says it visually; keep the badge for screen readers only. */}
        <div role="status" className={state.kind === 'approved' && newsOpen ? 'sr-only' : undefined}>
          {summary}
        </div>
        {details}
      </div>
      {state.kind === 'analysis' && <CardPlaceholder />}
    </>
  )
}

function Cards({ cards, holder, customerId }: { cards: ReturnType<typeof useCards>; holder: string; customerId: string }) {
  const { state, retry, refresh } = cards
  const [pending, setPending] = useState(false)
  // After a created card the slot stays busy until the refreshed value replaces this one.
  // shortcut: 201 + failed refresh leaves the slot busy until reload; upgrade by retrying refresh or clearing staleValue on failure.
  const [staleValue, setStaleValue] = useState<unknown>(null)
  const [message, setMessage] = useState<string | null>(null)
  const busy = pending || (staleValue !== null && state.kind === 'ready' && state.value === staleValue)
  const order = async () => {
    if (busy) return
    setPending(true)
    const result = await requestCard(customerId)
    setPending(false)
    if (result === 'ok' && state.kind === 'ready') setStaleValue(state.value)
    setMessage(result === 'max' ? 'Você já tem o máximo de cartões.' : result === 'error' ? 'Não foi possível pedir o cartão agora. Tente de novo.' : null)
    if (result !== 'error') refresh()
  }
  if (state.kind === 'ready')
    return (
      <ul aria-label="Seus cartões" className="flex flex-col gap-4">
        {state.value.cards.map((c, i) => (
          <li key={i}>
            <CreditCard holder={holder} last4={c.last4} expiry={c.expiry} limit={c.limit} />
          </li>
        ))}
        {state.value.remainingCards > 0 && (
          <li>
            <button
              type="button"
              onClick={() => void order()}
              aria-disabled={busy}
              aria-busy={busy}
              className={`${PLACEHOLDER_BOX} w-full max-w-90 aria-[disabled=false]:hover:border-ink aria-[disabled=false]:hover:text-ink aria-disabled:cursor-wait`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span className="text-label font-medium">{busy ? 'Pedindo cartão…' : 'Pedir outro cartão'}</span>
            </button>
          </li>
        )}
        {message && (
          <li role="presentation">
            <p role="alert" className="text-label text-danger">
              {message}
            </p>
          </li>
        )}
      </ul>
    )
  if (state.kind === 'timeout')
    return (
      <div className="flex flex-col gap-3">
        <p className="text-body">Seus cartões estão demorando mais que o normal.</p>
        <button type="button" onClick={retry} className="h-11 w-fit rounded-md bg-brand px-4 text-body font-semibold text-on-brand">
          Tentar de novo
        </button>
      </div>
    )
  return <CardPlaceholder text="Seus cartões estão sendo emitidos." />
}

export default function PainelPage() {
  const { status, customer } = useAuth()
  const { state, retry } = useProposal(customer?.id ?? null)
  const cards = useCards(customer?.id ?? null, state.kind === 'approved')
  const [newsOpen, setNewsOpen] = useState(true)
  const first = customer?.name.trim().split(/\s+/)[0]
  // Nothing renders until the session settles, so the name and the proposal appear together.
  if (status === 'loading') return null
  return (
    <>
      <h1 className="text-2xl leading-8 font-bold">{first ? `Olá, ${first}` : 'Olá'}</h1>
      {state.kind === 'approved' && newsOpen && <ApprovedNews onClose={() => setNewsOpen(false)} />}
      <Status state={state} retry={retry} newsOpen={newsOpen} />
      {state.kind === 'approved' && customer && <Cards cards={cards} holder={customer.name} customerId={customer.id} />}
    </>
  )
}
