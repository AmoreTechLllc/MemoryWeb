import { createContext } from 'react'
import type { Platform } from '../lib/platform'

export type ShellContext = {
  openDrawer: () => void
  platform: Platform
}

export const ShellCtx = createContext<ShellContext | null>(null)
