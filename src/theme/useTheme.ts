import { useCallback, useEffect, useRef, useState } from 'react'
import { applyTheme, resolveTheme, STORAGE_KEY, type Theme } from './theme'

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null // private mode: behave as nothing stored
  }
}

const isValid = (v: string | null) => v === 'light' || v === 'dark'

export function useTheme() {
  const [media] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)'),
  )
  const [theme, setTheme] = useState<Theme>(() =>
    resolveTheme(readStored(), media.matches),
  )

  const userChose = useRef(false)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    const onChange = (e: { matches: boolean }) => {
      if (!userChose.current && !isValid(readStored()))
        setTheme(e.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [media])

  const toggle = useCallback(() => {
    userChose.current = true
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // private mode: choice lasts only for this session
    }
    setTheme(next)
  }, [theme])

  return { theme, toggle }
}
