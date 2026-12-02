import { createContext, useContext } from 'react'

export type ThemePick = 'system' | 'light' | 'dim' | 'dark'

export type ThemeValue = {
  pick: ThemePick
  setPick: (pick: ThemePick) => void
}

export const ThemeContext = createContext<ThemeValue>({
  pick: 'system',
  setPick: () => {},
})

export function useTheme() {
  return useContext(ThemeContext)
}
