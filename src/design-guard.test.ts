/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const FORBIDDEN = [
  /\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|divide|placeholder|accent|caret|decoration|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g,
  /\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|divide|placeholder|accent|caret|decoration|shadow)-(?:white|black)\b/g,
  /-\[(?:#|rgb|hsl|oklch|color:)/gi,
  /["'`]#[0-9a-f]{3,8}\b/gi,
]

const findViolations = (source: string) =>
  FORBIDDEN.flatMap((re) => source.match(re) ?? [])

describe('design guard', () => {
  it('findViolations_SampleWithDefaultPaletteAndFixedColors_CatchesAll', () => {
    // Arrange
    const sample = `bg-blue-500 text-white bg-[#123] bg-[rgb(0,0,0)] fill-white fill="#fff" style={{ color: '#000' }}`

    // Act
    const found = findViolations(sample)

    // Assert
    expect(found).toEqual([
      'bg-blue-500',
      'text-white',
      'fill-white',
      '-[#',
      '-[rgb',
      '"#fff',
      "'#000",
    ])
  })

  it('SourceFiles_Tsx_UseOnlyDesignTokens', () => {
    // Arrange
    const files = (
      readdirSync(import.meta.dirname, { recursive: true }) as string[]
    ).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))

    // Act
    const violations = files.flatMap((f) =>
      findViolations(readFileSync(join(import.meta.dirname, f), 'utf8')).map(
        (m) => `${f}: ${m}`,
      ),
    )

    // Assert
    expect(violations, `Forbidden colors:\n${violations.join('\n')}`).toEqual(
      [],
    )
  })
})
