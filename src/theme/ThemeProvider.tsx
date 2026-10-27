import { useEffect, useState, type ReactNode } from 'react'
import { ThemeContext, type ThemePick } from './themeContext'

const KEY = 'paper-theme'

function read(): ThemePick {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    /* storage unavailable */
  }
  return 'light'
}

function apply(pick: ThemePick) {
  document.documentElement.classList.toggle('dark', pick === 'dark')
  try {
    const accent = localStorage.getItem('paper-setting-accent')
    if (accent) document.documentElement.style.setProperty('--accent', accent)
  } catch {
    /* theme remains usable when storage is unavailable */
  }
}

export default function ThemeProvider({ children }: { children: ReactNode }) {
  const [pick, setPick] = useState<ThemePick>(read)

  useEffect(() => {
    apply(pick)
    try {
      localStorage.setItem(KEY, pick)
    } catch {
      /* ignore */
    }
  }, [pick])

  return <ThemeContext.Provider value={{ pick, setPick }}>{children}</ThemeContext.Provider>
}
