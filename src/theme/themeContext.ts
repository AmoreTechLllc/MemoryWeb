import { createContext, useContext } from 'react'

export type ThemePick = 'light' | 'dark'

export type ThemeValue = {
  pick: ThemePick
  setPick: (pick: ThemePick) => void
}

export const ThemeContext = createContext<ThemeValue>({
  pick: 'light',
  setPick: () => {},
})

export function useTheme() {
  return useContext(ThemeContext)
}
