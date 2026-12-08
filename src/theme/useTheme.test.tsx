import { act, renderHook } from '@testing-library/react'
import { useTheme } from './useTheme'

function stubMatchMedia(initialDark: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>()
  const removeEventListener = vi.fn(
    (_: string, l: (e: { matches: boolean }) => void) => {
      listeners.delete(l)
    },
  )
  let matches = initialDark
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      get matches() {
        return matches
      },
      addEventListener: (_: string, l: (e: { matches: boolean }) => void) =>
        listeners.add(l),
      removeEventListener,
    })),
  )
  return {
    removeEventListener,
    fire(next: boolean) {
      matches = next
      listeners.forEach((l) => l({ matches: next }))
    },
  }
}

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    [true, 'dark'],
    [false, 'light'],
  ] as const)(
    'useTheme_NothingStoredSystemDark%s_Starts%s',
    (systemDark, expected) => {
      // Arrange
      stubMatchMedia(systemDark)

      // Act
      const { result } = renderHook(() => useTheme())

      // Assert
      expect(result.current.theme).toBe(expected)
    },
  )

  it('useTheme_StoredValue_WinsOverSystem', () => {
    // Arrange
    stubMatchMedia(true)
    localStorage.setItem('lastro-theme', 'light')

    // Act
    const { result } = renderHook(() => useTheme())

    // Assert
    expect(result.current.theme).toBe('light')
  })

  it('toggle_FromLight_FlipsSavesAndAppliesDarkClass', () => {
    // Arrange
    stubMatchMedia(false)
    const { result } = renderHook(() => useTheme())

    // Act
    act(() => result.current.toggle())

    // Assert
    expect(result.current.theme).toBe('dark')
    expect(localStorage.getItem('lastro-theme')).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('useTheme_SystemChangesWithNothingStored_FollowsSystem', () => {
    // Arrange
    const media = stubMatchMedia(false)
    const { result } = renderHook(() => useTheme())

    // Act
    act(() => media.fire(true))

    // Assert
    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('useTheme_SystemChangesAfterToggle_IsIgnored', () => {
    // Arrange
    const media = stubMatchMedia(false)
    const { result } = renderHook(() => useTheme())
    act(() => result.current.toggle())

    // Act
    act(() => media.fire(false))

    // Assert
    expect(result.current.theme).toBe('dark')
  })

  it('useTheme_StorageThrows_FallsBackToSystemAndToggleStillFlips', () => {
    // Arrange
    stubMatchMedia(true)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const { result } = renderHook(() => useTheme())

    // Act
    act(() => result.current.toggle())

    // Assert
    expect(result.current.theme).toBe('light')
    vi.restoreAllMocks()
  })

  it('useTheme_SetItemThrowsThenSystemChanges_IsIgnored', () => {
    // Arrange
    const media = stubMatchMedia(false)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const { result } = renderHook(() => useTheme())
    act(() => result.current.toggle())

    // Act
    act(() => media.fire(false))

    // Assert
    expect(result.current.theme).toBe('dark')
    vi.restoreAllMocks()
  })

  it('useTheme_Unmount_RemovesMediaListener', () => {
    // Arrange
    const media = stubMatchMedia(false)
    const { unmount } = renderHook(() => useTheme())

    // Act
    unmount()

    // Assert
    expect(media.removeEventListener).toHaveBeenCalledWith(
      'change',
      expect.any(Function),
    )
  })
})
