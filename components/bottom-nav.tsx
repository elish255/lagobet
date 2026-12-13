'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useState, type MouseEvent } from 'react'
import { ClipboardList, House, Radio, UserRound, Volleyball, type LucideIcon } from 'lucide-react'
import MyBetsSheet from '@/components/my-bets-sheet'

type NavKey = 'home' | 'sports' | 'live' | 'bets' | 'account'
type NavItem = { key: NavKey; label: string; href: string; icon: LucideIcon; scrollTargetId?: string }

const NAV_ITEMS: NavItem[] = [
  { key: 'home', label: 'Home', href: '/', icon: House },
  { key: 'sports', label: 'Michezo', href: '/?tab=sports', icon: Volleyball, scrollTargetId: 'matches' },
  { key: 'live', label: 'Live', href: '/?tab=live', icon: Radio, scrollTargetId: 'matches' },
  { key: 'bets', label: 'My Bets', href: '/account#bets-history', icon: ClipboardList },
  { key: 'account', label: 'Akaunti', href: '/account', icon: UserRound },
]

function activeKeyFor(pathname: string, tab: string | null): NavKey | null {
  if (pathname === '/account') return 'account'
  if (pathname !== '/') return null
  if (tab === 'live' || tab === 'sports') return tab
  return 'home'
}

// Label spans set suppressHydrationWarning: the language provider translates DOM text before this Suspense boundary hydrates.
const itemClass = 'relative flex flex-col items-center justify-center gap-1'
const labelClass = (active: boolean) => `text-[11px] leading-none ${active ? 'font-bold text-brand-text' : 'font-medium text-muted-foreground'}`

function ActiveBar() {
  return <span className="absolute left-1/2 top-0 h-[3px] w-5 -translate-x-1/2 rounded-full bg-primary" aria-hidden="true" />
}

export function BottomNav() {
  const pathname = usePathname()
  const tab = useSearchParams().get('tab')
  const [betsOpen, setBetsOpen] = useState(false)
  const closeBets = useCallback(() => setBetsOpen(false), [])
  const activeKey = activeKeyFor(pathname, tab)
  const onHome = pathname === '/'

  function switchHomeTab(event: MouseEvent<HTMLAnchorElement>, item: NavItem) {
    if (!onHome || item.href.startsWith('/account')) return
    event.preventDefault()
    window.history.pushState(null, '', item.href)
    window.requestAnimationFrame(() => {
      if (item.scrollTargetId) {
        document.getElementById(item.scrollTargetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    })
  }

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(3.5rem+env(safe-area-inset-bottom))] grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_16px_rgb(0_0_0/0.07)] xl:hidden" aria-label="Urambazaji wa chini">
        {NAV_ITEMS.map((item) => {
          const active = activeKey === item.key
          const Icon = item.icon
          const iconClass = active ? 'text-brand-text' : 'text-muted-foreground'

          if (item.key === 'bets') {
            return (
              <button key={item.key} type="button" onClick={() => setBetsOpen(true)} aria-haspopup="dialog" aria-expanded={betsOpen} className={itemClass}>
                <Icon size={20} aria-hidden="true" className={iconClass} />
                <span suppressHydrationWarning className={labelClass(false)}>{item.label}</span>
              </button>
            )
          }

          const onClick = (event: MouseEvent<HTMLAnchorElement>) => switchHomeTab(event, item)

          if (item.key === 'live') {
            return (
              <Link key={item.key} href={item.href} onClick={onClick} aria-current={active ? 'page' : undefined} aria-label="Mechi za live" className="flex items-start justify-center">
                <span className={`relative -mt-4 flex size-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-full border-[3px] border-card bg-gradient-to-br text-on-media shadow-lg ${active ? 'from-fab-to to-crash' : 'from-pitch-from to-pitch-to'}`}>
                  <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-fab-to ring-2 ring-fab-to/35" aria-hidden="true" />
                  <Icon size={18} aria-hidden="true" />
                  <span className="text-[9px] font-extrabold uppercase leading-none tracking-wider">Live</span>
                </span>
              </Link>
            )
          }

          return (
            <Link key={item.key} href={item.href} onClick={onClick} aria-current={active ? 'page' : undefined} className={itemClass}>
              {active && <ActiveBar />}
              <Icon size={20} aria-hidden="true" className={iconClass} />
              <span suppressHydrationWarning className={labelClass(active)}>{item.label}</span>
            </Link>
          )
        })}
      </nav>
      <MyBetsSheet open={betsOpen} onClose={closeBets} />
    </>
  )
}
