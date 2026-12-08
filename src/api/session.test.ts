import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearSession,
  getAccessToken,
  notifySessionExpired,
  onSessionExpired,
  resetSessionForTests,
  setAccessToken,
} from './session'

describe('session', () => {
  beforeEach(() => {
    resetSessionForTests()
    vi.restoreAllMocks()
  })

  it('getAccessToken_noTokenSet_returnsNull', () => {
    // Arrange // Act
    const token = getAccessToken()

    // Assert
    expect(token).toBeNull()
  })

  it('setAccessToken_thenGet_returnsToken', () => {
    // Arrange
    setAccessToken('abc')

    // Act
    const token = getAccessToken()

    // Assert
    expect(token).toBe('abc')
  })

  it('clearSession_afterSet_returnsNull', () => {
    // Arrange
    setAccessToken('abc')

    // Act
    clearSession()

    // Assert
    expect(getAccessToken()).toBeNull()
  })

  it('notifySessionExpired_handlerRegistered_callsHandlerOnce', () => {
    // Arrange
    const handler = vi.fn<() => void>()
    onSessionExpired(handler)

    // Act
    notifySessionExpired()

    // Assert
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('notifySessionExpired_afterUnregister_doesNotCallHandler', () => {
    // Arrange
    const handler = vi.fn<() => void>()
    const unregister = onSessionExpired(handler)
    unregister()

    // Act
    notifySessionExpired()

    // Assert
    expect(handler).not.toHaveBeenCalled()
  })

  it('setAccessToken_anyToken_neverTouchesWebStorage', () => {
    // Arrange
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    // Act
    setAccessToken('secret-token')
    clearSession()
    setAccessToken('other-token')

    // Assert
    expect(setItem).not.toHaveBeenCalled()
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('token')
  })
})
