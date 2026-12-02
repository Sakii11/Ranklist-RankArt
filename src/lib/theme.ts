export type UiTheme = 'dark' | 'light'

const THEME_KEY = 'ranklist:theme'

export function getUiTheme(): UiTheme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyUiTheme(theme: UiTheme): void {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* ignore */
  }
}
