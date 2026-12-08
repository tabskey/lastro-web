import { describe, expect, it } from 'vitest'
import { maskCpf, maskDate } from './format'

describe('maskCpf', () => {
  it.each([
    ['', ''],
    ['5', '5'],
    ['529', '529'],
    ['5299', '529.9'],
    ['529982', '529.982'],
    ['5299822', '529.982.2'],
    ['529982247', '529.982.247'],
    ['5299822472', '529.982.247-2'],
    ['52998224725', '529.982.247-25'],
    ['529982247259999', '529.982.247-25'],
    ['529.982.247-25', '529.982.247-25'],
    ['a5b2c9', '529'],
  ])('maskCpf_%j_returns%j', (input, expected) => {
    // Arrange // Act
    const result = maskCpf(input)

    // Assert
    expect(result).toBe(expected)
  })
})

describe('maskDate', () => {
  it.each([
    ['', ''],
    ['1', '1'],
    ['15', '15'],
    ['150', '15/0'],
    ['1503', '15/03'],
    ['15031', '15/03/1'],
    ['15031990', '15/03/1990'],
    ['150319901234', '15/03/1990'],
    ['15/03/1990', '15/03/1990'],
    ['x1y5', '15'],
  ])('maskDate_%j_returns%j', (input, expected) => {
    // Arrange // Act
    const result = maskDate(input)

    // Assert
    expect(result).toBe(expected)
  })
})
