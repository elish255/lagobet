'use client'

import Link from 'next/link'
import { Languages, Menu, Plus, Search } from 'lucide-react'
import BrandMark from '@/components/home/brand-mark'
import ThemeToggle from '@/components/home/theme-toggle'
import { useLanguage } from '@/components/language-provider'

type Props = {
  signedIn: boolean
  balanceLabel: string
  onMenu: () => void
  onHome: () => void
  onSearch?: () => void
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

export default function SiteHeader({ signedIn, balanceLabel, onMenu, onHome, onSearch }: Props) {
  return (
    <header id="top" className="sticky top-0 z-40 bg-header text-on-media shadow-md">
      <div className="flex h-13 items-center gap-1 px-2">
        <button type="button" onClick={onMenu} aria-label="Fungua menyu" className="grid size-9 shrink-0 place-items-center rounded-lg transition hover:bg-on-media/10 xl:hidden">
          <Menu size={22} aria-hidden="true" />
        </button>
        <Link href="/" onClick={onHome} aria-label="Lagobet nyumbani" className="flex shrink-0 items-center rounded-lg">
          <BrandMark size={26} className="text-lg sm:text-xl" inverted showIcon={false} />
        </Link>
        <div className="ml-auto flex min-w-0 items-center gap-1">
          {onSearch && (
            <button type="button" onClick={onSearch} aria-label="Tafuta mechi" className="grid size-9 shrink-0 place-items-center rounded-lg transition hover:bg-on-media/10">
              <Search size={20} aria-hidden="true" />
            </button>
          )}
          <ThemeToggle className="text-on-media/85 hover:bg-on-media/10 hover:text-on-media" />
          <LanguageToggle className="hidden sm:inline-flex" />
          {signedIn ? (
            <>
              <Link href="/account" aria-label={`Salio: ${balanceLabel}`} className="inline-flex h-8 min-w-0 items-center rounded-md bg-on-media/10 px-2.5 font-mono text-sm font-bold tabular-nums">
                <span className="truncate">{balanceLabel}</span>
              </Link>
              <Link href="/deposit" className="inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1 rounded-md bg-on-media px-2 text-xs font-extrabold text-header transition hover:brightness-105 sm:px-3">
                <Plus size={16} aria-hidden="true" className="sm:hidden" />
                <span className="sr-only sm:not-sr-only">Weka fedha</span>
              </Link>
            </>
          ) : (
            <>
              <Link href="/auth?mode=signup" className="inline-flex h-8 shrink-0 items-center rounded-md bg-on-media px-3 text-xs font-extrabold text-header transition hover:brightness-105">Jisajili</Link>
              <Link href="/auth?mode=login" className="inline-flex h-8 shrink-0 items-center rounded-md border border-on-media/70 px-3 text-xs font-bold transition hover:bg-on-media/10">Ingia</Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
