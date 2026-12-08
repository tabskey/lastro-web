import { describe, expect, it } from 'vitest'
import { buildProxy } from './proxy.config.ts'

describe('buildProxy', () => {
  it('buildProxy_NoEnv_UsesDefaultLocalPorts', () => {
    // Arrange
    // Act
    const proxy = buildProxy()

    // Assert
    expect(proxy['/api/v1/clientes'].target).toBe('http://localhost:5171')
    expect(proxy['/api/v1/auth'].target).toBe('http://localhost:5171')
    expect(proxy['/api/v1/propostas'].target).toBe('http://localhost:5172')
    expect(proxy['/api/v1/cartoes'].target).toBe('http://localhost:5175')
  })

  it('buildProxy_EnvOverrides_UsesConfiguredTargets', () => {
    // Arrange
    const env = {
      CUSTOMERS_API_URL: 'http://customers:8080',
      PROPOSALS_API_URL: 'http://proposals:8080',
      CARDS_API_URL: 'http://cards:8080',
    }

    // Act
    const proxy = buildProxy(env)

    // Assert
    expect(proxy['/api/v1/clientes'].target).toBe('http://customers:8080')
    expect(proxy['/api/v1/auth'].target).toBe('http://customers:8080')
    expect(proxy['/api/v1/propostas'].target).toBe('http://proposals:8080')
    expect(proxy['/api/v1/cartoes'].target).toBe('http://cards:8080')
  })

  it('buildProxy_AnyRoute_KeepsOriginAndDoesNotRewriteCookies', () => {
    // Arrange
    // Act
    const routes = Object.values(buildProxy())

    // Assert
    for (const route of routes) {
      expect(route.changeOrigin).toBe(false)
      expect(route.cookieDomainRewrite).toBeUndefined()
    }
  })

  it('buildProxy_UnknownApiPath_FallsBackToCustomersAfterSpecificPrefixes', () => {
    // Arrange
    const env = { CUSTOMERS_API_URL: 'http://customers:8080' }

    // Act
    const proxy = buildProxy(env)
    const keys = Object.keys(proxy)

    // Assert
    expect(proxy['/api'].target).toBe('http://customers:8080')
    expect(keys[keys.length - 1]).toBe('/api')
  })
})
