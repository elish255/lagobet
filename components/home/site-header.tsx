'use client'

import Link from 'next/link'
import { Languages, Menu, Plus } from 'lucide-react'
import BrandMark from '@/components/home/brand-mark'
import ThemeToggle from '@/components/home/theme-toggle'
import { useLanguage } from '@/components/language-provider'

type Props = {
  signedIn: boolean
  balanceLabel: string
  onMenu: () => void
  onHome: () => void
}

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { language, toggleLanguage } = useLanguage()
  return (
    <button
      type="button"
      onClick={toggleLanguage}
      aria-label={language === 'sw' ? 'Switch website language to English' : 'Badili lugha ya tovuti iwe Kiswahili'}
      title={language === 'sw' ? 'English' : 'Kiswahili'}
      className={`h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-extrabold text-muted-foreground transition hover:text-foreground ${className}`}
    >
      <Languages size={15} aria-hidden="true" />
      {language === 'sw' ? 'EN' : 'SW'}
    </button>
  )
}

export default function SiteHeader({ signedIn, balanceLabel, onMenu, onHome }: Props) {
  return (
    <header id="top" className="sticky top-0 z-40 border-b border-border bg-card">
      <div className="flex h-13 items-center gap-2 px-3">
        <button type="button" onClick={onMenu} aria-label="Fungua menyu" className="grid size-9 shrink-0 place-items-center rounded-lg text-foreground transition hover:bg-surface xl:hidden">
          <Menu size={22} aria-hidden="true" />
        </button>
        <Link href="/" onClick={onHome} aria-label="Lagobet nyumbani" className="flex shrink-0 items-center rounded-lg">
          <BrandMark />
        </Link>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <ThemeToggle />
          <LanguageToggle className="hidden sm:inline-flex" />
          {signedIn ? (
            <>
              <Link href="/account" aria-label={`Salio: ${balanceLabel}`} className="inline-flex h-9 min-w-0 items-center rounded-full border border-border bg-surface px-3 font-mono text-sm font-bold tabular-nums text-foreground">
                <span className="truncate">{balanceLabel}</span>
              </Link>
              <Link href="/deposit" className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-full bg-primary px-2.5 text-xs font-extrabold text-primary-foreground transition hover:brightness-105 sm:px-3.5">
                <Plus size={16} aria-hidden="true" className="sm:hidden" />
                <span className="sr-only sm:not-sr-only">Weka fedha</span>
              </Link>
            </>
          ) : (
            <>
              <Link href="/auth?mode=login" className="inline-flex h-9 shrink-0 items-center rounded-full border border-border bg-card px-3.5 text-xs font-bold text-foreground transition hover:border-primary">Ingia</Link>
              <Link href="/auth?mode=signup" className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-3.5 text-xs font-extrabold text-primary-foreground transition hover:brightness-105">Jisajili</Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
