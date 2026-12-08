import { describe, expect, it } from 'vitest'
import {
  isAdult,
  isValidCpf,
  isValidEmail,
  parseBirthDate,
  parseIncome,
  passwordError,
  validateRegister,
} from './validation'

const TODAY = new Date(2026, 5, 15) // 2026-06-15, injected: never the real clock

describe('isValidCpf', () => {
  it.each([
    ['529.982.247-25', true],
    ['52998224725', true],
    ['00000082066', true],
    ['529.982.247-24', false],
    ['111.111.111-11', false],
    ['00000000000', false],
    ['5299822472', false],
    ['529982247255', false],
    ['', false],
    ['abc', false],
  ])('isValidCpf_%s_returns%s', (input, expected) => {
    // Arrange // Act
    const result = isValidCpf(input)

    // Assert
    expect(result).toBe(expected)
  })
})

describe('isValidEmail', () => {
  it.each([
    ['ana@gmail.com', true],
    ['  ana@gmail.com  ', true],
    ['a.b+c@sub.dominio.com.br', true],
    ['ana', false],
    ['ana@', false],
    ['@gmail.com', false],
    ['ana@gmail', false],
    ['a@@b.com', false],
    ['a na@gmail.com', false],
    ['', false],
  ])('isValidEmail_%j_returns%s', (input, expected) => {
    // Arrange // Act
    const result = isValidEmail(input)

    // Assert
    expect(result).toBe(expected)
  })
})

describe('passwordError', () => {
  it.each([
    ['a'.repeat(14), 'Senha deve ter no mínimo 15 caracteres.'],
    ['', 'Senha deve ter no mínimo 15 caracteres.'],
    ['a'.repeat(15), null],
    ['a'.repeat(128), null],
    ['a'.repeat(129), 'Senha deve ter no máximo 128 caracteres.'],
    [' ' + 'a'.repeat(14), null], // spaces count, no trim
    ['a'.repeat(14) + ' ', null],
    ['😀'.repeat(15), null], // 15 code points (30 UTF-16 units)
    ['😀'.repeat(14), 'Senha deve ter no mínimo 15 caracteres.'],
    ['😀'.repeat(128), null],
    ['😀'.repeat(129), 'Senha deve ter no máximo 128 caracteres.'],
    ['é'.repeat(15), null], // NFC: 15 code points, not 30
    ['é'.repeat(14), 'Senha deve ter no mínimo 15 caracteres.'],
  ])('passwordError_case%#_returnsExpected', (input, expected) => {
    // Arrange // Act
    const result = passwordError(input)

    // Assert
    expect(result).toBe(expected)
  })
})

describe('parseBirthDate', () => {
  it.each([
    ['15/03/1990', '1990-03-15'],
    ['29/02/2000', '2000-02-29'],
    ['29/02/2001', null],
    ['31/02/2000', null],
    ['00/01/2000', null],
    ['10/13/2000', null],
    ['1/1/2000', null],
    ['15031990', null],
    ['', null],
  ])('parseBirthDate_%j_returns%j', (input, expected) => {
    // Arrange // Act
    const result = parseBirthDate(input)

    // Assert
    expect(result).toBe(expected)
  })
})

describe('isAdult', () => {
  it.each([
    ['2008-06-15', true], // turns 18 today
    ['2008-06-16', false], // turns 18 tomorrow
    ['2008-06-14', true],
    ['1990-01-01', true],
    ['2020-01-01', false],
  ])('isAdult_%s_returns%s', (iso, expected) => {
    // Arrange // Act
    const result = isAdult(iso, TODAY)

    // Assert
    expect(result).toBe(expected)
  })
})

describe('parseIncome', () => {
  it.each([
    ['3500', 3500],
    ['3500,5', 3500.5],
    ['3.500,50', 3500.5],
    ['R$ 3.500,50', 3500.5],
    ['0', 0],
    ['-100', null],
    ['abc', null],
    ['', null],
    ['3500,555', null],
    ['3.500', 3500],
    ['1.234.567', 1234567],
    ['3500.00', 3500],
    ['3.5', 3.5],
    ['3500.5', 3500.5],
    ['3.5000', null],
    ['3..5', null],
    ['3.50.0', null],
    ['3.500.00', null],
    ['1,2,3', null],
    ['3,5,0', null],
    ['35.00,50', null],
    ['1.234.567,89', 1234567.89],
    ['3500,50', 3500.5],
    ['3500.555', null],
    ['R$\u00a03.500,50', 3500.5],
  ])('parseIncome_%j_returns%j', (input, expected) => {
    // Arrange // Act
    const result = parseIncome(input)

    // Assert
    expect(result).toBe(expected)
  })
})

describe('parseIncome round trip', () => {
  it('parseIncome_intlFormattedBrl_returnsOriginalValue', () => {
    // Arrange
    const formatted = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(3500.5)

    // Act
    const result = parseIncome(formatted)

    // Assert
    expect(result).toBe(3500.5)
  })
})

describe('validateRegister', () => {
  const valid = {
    name: 'Maria Silva',
    cpf: '529.982.247-25',
    email: 'maria@gmail.com',
    birthDate: '15/03/1990',
    monthlyIncome: '3.500,50',
    password: 'a'.repeat(15),
  }

  it('validateRegister_allValid_returnsEmptyObject', () => {
    // Arrange // Act
    const errors = validateRegister(valid, TODAY)

    // Assert
    expect(errors).toEqual({})
  })

  it('validateRegister_allEmpty_returnsMessageForEveryField', () => {
    // Arrange
    const empty = { name: '', cpf: '', email: '', birthDate: '', monthlyIncome: '', password: '' }

    // Act
    const errors = validateRegister(empty, TODAY)

    // Assert
    expect(errors).toEqual({
      name: 'Informe seu nome.',
      cpf: 'CPF inválido.',
      email: 'E-mail inválido.',
      birthDate: 'Data inválida.',
      monthlyIncome: 'Informe uma renda válida.',
      password: 'Senha deve ter no mínimo 15 caracteres.',
    })
  })

  it.each([
    ['name', 'a'.repeat(201), 'Nome deve ter no máximo 200 caracteres.'],
    ['email', `${'a'.repeat(250)}@b.co`, 'E-mail inválido.'],
    ['monthlyIncome', '10000000000000', 'Informe uma renda válida.'],
  ])('validateRegister_%sOverServerLimit_returnsMessage', (field, value, message) => {
    // Arrange // Act
    const errors = validateRegister({ ...valid, [field]: value }, TODAY)

    // Assert
    expect(errors).toEqual({ [field]: message })
  })

  it('validateRegister_blankName_returnsNameMessage', () => {
    // Arrange // Act
    const errors = validateRegister({ ...valid, name: '   ' }, TODAY)

    // Assert
    expect(errors).toEqual({ name: 'Informe seu nome.' })
  })

  it('validateRegister_underageBirthDate_returnsAdultMessage', () => {
    // Arrange // Act
    const errors = validateRegister({ ...valid, birthDate: '16/06/2008' }, TODAY)

    // Assert
    expect(errors).toEqual({ birthDate: 'É necessário ter 18 anos ou mais.' })
  })

  it('validateRegister_impossibleDate_returnsInvalidDateMessage', () => {
    // Arrange // Act
    const errors = validateRegister({ ...valid, birthDate: '31/02/2000' }, TODAY)

    // Assert
    expect(errors).toEqual({ birthDate: 'Data inválida.' })
  })

  it('validateRegister_longPassword_returnsMaxMessage', () => {
    // Arrange // Act
    const errors = validateRegister({ ...valid, password: 'a'.repeat(129) }, TODAY)

    // Assert
    expect(errors).toEqual({ password: 'Senha deve ter no máximo 128 caracteres.' })
  })
})
