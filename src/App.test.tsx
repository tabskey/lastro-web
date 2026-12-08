import { render, screen } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('App_Render_ShowsProductNameAsHeading', () => {
    // Arrange
    // Act
    render(<App />)

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Lastro' })).toBeInTheDocument()
  })
})
