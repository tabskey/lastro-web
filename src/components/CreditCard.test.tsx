import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CreditCard from './CreditCard'

const renderCard = (props: Partial<Parameters<typeof CreditCard>[0]> = {}) =>
  render(<CreditCard holder="Ana Souza" last4="4821" expiry="12/31" limit={5000} {...props} />)

describe('CreditCard', () => {
  it('CreditCard_default_exposesArticleWithAccessibleName', () => {
    // Arrange // Act
    renderCard()

    // Assert
    expect(screen.getByRole('article', { name: 'Cartão de crédito final 4821' })).toBeInTheDocument()
  })

  it('CreditCard_default_showsBrandAndMaskedNumberInMono', () => {
    // Arrange // Act
    renderCard()

    // Assert
    expect(screen.getByText('Lastro')).toBeInTheDocument()
    expect(screen.getByText('•••• •••• •••• 4821')).toHaveClass('font-mono')
  })

  it('CreditCard_holder_keepsOriginalCaseAndUppercasesViaCss', () => {
    // Arrange // Act
    renderCard()

    // Assert
    expect(screen.getByText('Ana Souza')).toHaveClass('uppercase')
  })

  it.each([[null], ['']])('CreditCard_holder%j_omitsNameLine', (holder) => {
    // Arrange // Act
    const { container } = renderCard({ holder })

    // Assert
    expect(container).not.toHaveTextContent('Ana Souza')
    expect(container.querySelector('.uppercase')).toBeNull()
  })

  it('CreditCard_default_showsExpiryAndFormattedLimit', () => {
    // Arrange // Act
    renderCard()

    // Assert
    expect(screen.getByText('Validade 12/31')).toBeInTheDocument()
    expect(screen.getByText('Limite')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s5\.000,00/).textContent?.replace(/\u00a0/g, ' ')).toBe('R$ 5.000,00')
  })

  it('CreditCard_default_chipIsDecorativeAriaHidden', () => {
    // Arrange // Act
    const { container } = renderCard()

    // Assert
    const chip = container.querySelector('article .bg-gold')
    expect(chip).not.toBeNull()
    expect(chip).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByText('Chip')).not.toBeInTheDocument()
  })

  it('CreditCard_default_usesThemeTokensForFace', () => {
    // Arrange // Act
    renderCard()

    // Assert
    const card = screen.getByRole('article')
    expect(card).toHaveClass('bg-brand')
    expect(card).toHaveClass('text-on-brand')
  })

  it('CreditCard_default_isResponsiveWithCardAspect', () => {
    // Arrange // Act
    renderCard()

    // Assert
    const card = screen.getByRole('article')
    expect(card).toHaveClass('w-full', 'aspect-card')
    expect(card.className).toMatch(/\bmax-w-/)
  })
})
