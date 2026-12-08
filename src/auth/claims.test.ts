import { describe, expect, it } from 'vitest'
import { readClaims } from './claims'
import { makeToken } from './testing.test-helper'

describe('readClaims', () => {
  it('readClaims_validToken_returnsIdAndName', () => {
    // Arrange
    const token = makeToken({ sub: 'c-1', name: 'Maria Silva' })

    // Act
    const claims = readClaims(token)

    // Assert
    expect(claims).toEqual({ id: 'c-1', name: 'Maria Silva' })
  })

  it('readClaims_accentedName_decodesUtf8', () => {
    // Arrange
    const token = makeToken({ sub: 'c-2', name: 'José Conceição' })

    // Act
    const claims = readClaims(token)

    // Assert
    expect(claims).toEqual({ id: 'c-2', name: 'José Conceição' })
  })

  it('readClaims_base64urlCharsInPayload_decodes', () => {
    // Arrange: '???>>>' style bytes produce '-' and '_' in base64url
    const name = 'ÿþ??>>~~'
    const token = makeToken({ sub: 'a', name })
    expect(token.split('.')[1]).toMatch(/[-_]/)

    // Act
    const claims = readClaims(token)

    // Assert
    expect(claims).toEqual({ id: 'a', name })
  })

  it.each([
    ['garbage', 'not-a-token'],
    ['empty', ''],
    ['two parts', 'aaa.bbb'],
    ['payload not json', `x.${Buffer.from('hello').toString('base64url')}.y`],
    ['payload not base64', 'x.!!!.y'],
  ])('readClaims_%s_returnsNull', (_label, token) => {
    // Arrange // Act
    const claims = readClaims(token)

    // Assert
    expect(claims).toBeNull()
  })
})
