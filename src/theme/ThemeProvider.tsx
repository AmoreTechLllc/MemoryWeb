import { useEffect, useState, type ReactNode } from 'react'
import { ThemeContext, type ThemePick } from './themeContext'

const KEY = 'paper-theme'

function read(): ThemePick {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'system' || v === 'light' || v === 'dim' || v === 'dark') return v
  } catch {
    /* storage unavailable */
  }
  return 'system'
}

function apply(pick: ThemePick, systemDark = false) {
  const effective = pick === 'system' ? (systemDark ? 'dim' : 'light') : pick
  document.documentElement.classList.toggle('dark', effective !== 'light')
  document.documentElement.classList.toggle('dim', effective === 'dim')
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', background)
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
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => apply(pick, media.matches)
    sync()
    if (pick === 'system') media.addEventListener('change', sync)
    try {
      localStorage.setItem(KEY, pick)
    } catch {
      /* ignore */
    }
    return () => media.removeEventListener('change', sync)
  }, [pick])

  return <ThemeContext.Provider value={{ pick, setPick }}>{children}</ThemeContext.Provider>
}
