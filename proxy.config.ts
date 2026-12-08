import type { ProxyOptions } from 'vite'

export type ApiTargets = {
  CUSTOMERS_API_URL?: string
  PROPOSALS_API_URL?: string
  CARDS_API_URL?: string
}

// Same-origin proxy: cookies pass through unchanged, so no cookie rewriting.
export function buildProxy(env: ApiTargets = {}): Record<string, ProxyOptions> {
  const customers = env.CUSTOMERS_API_URL || 'http://localhost:5171'
  const proposals = env.PROPOSALS_API_URL || 'http://localhost:5172'
  const cards = env.CARDS_API_URL || 'http://localhost:5175'

  return {
    '/api/v1/clientes': { target: customers, changeOrigin: false },
    '/api/v1/auth': { target: customers, changeOrigin: false },
    '/api/v1/propostas': { target: proposals, changeOrigin: false },
    '/api/v1/cartoes': { target: cards, changeOrigin: false },
    // Last on purpose: unknown /api paths hit a real backend 404 instead of the SPA index.html.
    '/api': { target: customers, changeOrigin: false },
  }
}
