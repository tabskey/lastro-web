import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeToggle } from './ThemeToggle'

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('ThemeToggle_LightMode_ShowsUseDarkActionWithoutAriaPressed', () => {
    // Arrange
    // Act
    render(<ThemeToggle />)

    // Assert
    const button = screen.getByRole('button', { name: 'Usar tema escuro' })
    expect(button).not.toHaveAttribute('aria-pressed')
    expect(button).toHaveAttribute('type', 'button')
    expect(button.querySelector('svg')).toHaveAttribute('data-icon', 'moon')
  })

  it('ThemeToggle_Click_SwitchesToDarkAndFlipsName', async () => {
    // Arrange
    render(<ThemeToggle />)

    // Act
    await userEvent.click(
      screen.getByRole('button', { name: 'Usar tema escuro' }),
    )

    // Assert
    const button = screen.getByRole('button', { name: 'Usar tema claro' })
    expect(button).not.toHaveAttribute('aria-pressed')
    expect(button.querySelector('svg')).toHaveAttribute('data-icon', 'sun')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
