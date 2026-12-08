import { usePolling, type PollingOptions } from './usePolling'

export type ProposalState =
  | { kind: 'loading' }
  | { kind: 'analysis' }
  | { kind: 'approved'; maxCards: number; limitPerCard: number }
  | { kind: 'denied' }
  | { kind: 'timeout' }
  | { kind: 'error' }

type Decided = Extract<ProposalState, { kind: 'approved' | 'denied' }>

// Anything but a decided proposal counts as "still in analysis".
async function parse(res: Response): Promise<Decided | null> {
  const body = await res.json()
  if (body.status === 'Approved') return { kind: 'approved', maxCards: body.maxCards, limitPerCard: body.limitPerCard }
  if (body.status === 'Denied') return { kind: 'denied' }
  return null
}

export function useProposal(customerId: string | null, options?: PollingOptions) {
  const { state, retry } = usePolling(customerId && '/api/v1/propostas/' + encodeURIComponent(customerId), parse, options)
  const mapped: ProposalState = state.kind === 'ready' ? state.value : state.kind === 'pending' ? { kind: 'analysis' } : state
  return { state: mapped, retry }
}
