/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const css = readFileSync(join(import.meta.dirname, 'index.css'), 'utf8')
const block = (re: RegExp) => css.match(re)?.[1] ?? ''
const theme = block(/@theme[^{]*\{([^}]*)\}/)
const root = block(/:root\s*\{([^}]*)\}/)
const dark = block(/\.dark\s*\{([^}]*)\}/)

const LIGHT = {
  surface: '#F6F4EF',
  'surface-raised': '#FFFFFF',
  line: '#DDD8CD',
  ink: '#16201F',
  'ink-muted': '#56625F',
  brand: '#0E4A47',
  'on-brand': '#FFFFFF',
  gold: '#B07F24',
  success: '#1E7347',
  danger: '#B3261E',
}
const DARK = {
  surface: '#0D1413',
  'surface-raised': '#16201E',
  line: '#2B3734',
  ink: '#EDF1EF',
  'ink-muted': '#A2ADAA',
  brand: '#5DB0A6',
  'on-brand': '#0D1413',
  gold: '#D8AC57',
  success: '#5BC08C',
  danger: '#F2857D',
}
const hasVar = (b: string, name: string, hex: string) =>
  new RegExp(`--${name}\\s*:\\s*${hex}\\s*;`, 'i').test(b)

describe('index.css', () => {
  it('IndexCss_DefaultPalette_IsDisabled', () => {
    // Arrange
    // Act
    // Assert
    expect(css).toMatch(/--color-\*\s*:\s*initial/)
  })

  it.each(Object.keys(LIGHT))('IndexCss_Token%s_IsExposedInTheme', (name) => {
    // Arrange
    // Act
    // Assert
    expect(theme).toMatch(new RegExp(`--color-${name}\\s*:`))
  })

  it.each(Object.entries(LIGHT))(
    'IndexCss_Token%s_HasLightValueInRoot',
    (name, hex) => {
      // Arrange
      // Act
      // Assert
      expect(hasVar(root, name, hex)).toBe(true)
    },
  )

  it.each(Object.entries(DARK))(
    'IndexCss_Token%s_HasDarkValueInDarkClass',
    (name, hex) => {
      // Arrange
      // Act
      // Assert
      expect(hasVar(dark, name, hex)).toBe(true)
    },
  )

  it('IndexCss_DarkVariant_UsesDarkClass', () => {
    // Arrange
    // Act
    // Assert
    expect(css).toMatch(/@custom-variant\s+dark\s*\([^)]*\.dark[^)]*\)/)
  })
})
