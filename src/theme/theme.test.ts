import { applyTheme, resolveTheme } from './theme'

describe('resolveTheme', () => {
  it.each([
    ['dark', false, 'dark'],
    ['light', true, 'light'],
    [null, true, 'dark'],
    [null, false, 'light'],
    ['banana', true, 'dark'],
    ['banana', false, 'light'],
  ] as const)(
    'resolveTheme_Stored%sSystemDark%s_Returns%s',
    (stored, systemDark, expected) => {
      // Arrange
      // Act
      const result = resolveTheme(stored, systemDark)

      // Assert
      expect(result).toBe(expected)
    },
  )
})

describe('applyTheme', () => {
  it('applyTheme_Dark_AddsClassAndSetsColorScheme', () => {
    // Arrange
    const root = document.createElement('html')

    // Act
    applyTheme('dark', root)

    // Assert
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.style.colorScheme).toBe('dark')
  })

  it('applyTheme_LightAfterDark_RemovesClassAndSetsColorScheme', () => {
    // Arrange
    const root = document.createElement('html')
    applyTheme('dark', root)

    // Act
    applyTheme('light', root)

    // Assert
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.style.colorScheme).toBe('light')
  })
})
