export type Theme = 'light' | 'dark'

export const STORAGE_KEY = 'lastro-theme'

export function resolveTheme(
  stored: string | null,
  systemPrefersDark: boolean,
): Theme {
  if (stored === 'light' || stored === 'dark') return stored
  return systemPrefersDark ? 'dark' : 'light'
}

export function applyTheme(
  theme: Theme,
  root: HTMLElement = document.documentElement,
) {
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}
