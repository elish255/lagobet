'use client'

import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { getServerTheme, getTheme, setTheme, subscribeToTheme } from '@/lib/theme'

export default function ThemeToggle({ className = 'border border-border bg-surface text-muted-foreground hover:text-foreground' }: { className?: string }) {
  const theme = useSyncExternalStore(subscribeToTheme, getTheme, getServerTheme)
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Badili kuwa mwonekano wa mwanga' : 'Badili kuwa mwonekano wa giza'}
      aria-pressed={isDark}
      className={`grid size-9 shrink-0 place-items-center rounded-lg transition ${className}`}
    >
      {isDark ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
    </button>
  )
}
