import { usePolling, type PollingOptions } from './usePolling'

export type CardItem = { last4: string; expiry: string; limit: number; status: string }
export type CardsValue = { maxCards: number; remainingCards: number; limitPerCard: number; cards: CardItem[] }

type RawCard = { maskedNumber?: string; expiry: string; limit: number; status: string }

async function parse(res: Response): Promise<CardsValue | null> {
  const body = await res.json()
  const cards = (body.cards as RawCard[]).flatMap((c) => {
    const last4 = /(\d{4})\D*$/.exec(c.maskedNumber ?? '')?.[1]
    return last4 ? [{ last4, expiry: c.expiry, limit: c.limit, status: c.status }] : []
  })
  return cards.length ? { maxCards: body.maxCards, remainingCards: body.remainingCards ?? 0, limitPerCard: body.limitPerCard, cards } : null
}

export function useCards(customerId: string | null, enabled: boolean, options?: PollingOptions) {
  const { state, retry, refresh } = usePolling(enabled && customerId ? '/api/v1/cartoes/' + encodeURIComponent(customerId) : null, parse, options)
  return { state: enabled && customerId ? state : ({ kind: 'idle' } as const), retry, refresh }
}
