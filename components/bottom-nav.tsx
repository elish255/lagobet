'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useState, type MouseEvent } from 'react'
import { ClipboardList, Gamepad2, House, LayoutGrid, UserRound, type LucideIcon } from 'lucide-react'
import { OPEN_MENU_EVENT } from '@/lib/menu-events'
import MyBetsSheet from '@/components/my-bets-sheet'

type NavKey = 'home' | 'menu' | 'games' | 'bets' | 'account'
type NavItem = { key: NavKey; label: string; href: string; icon: LucideIcon; scrollTargetId?: string }

const NAV_ITEMS: NavItem[] = [
  { key: 'home', label: 'Home', href: '/', icon: House },
  { key: 'menu', label: 'A-Z Menu', href: '/?menu=1', icon: LayoutGrid },
  { key: 'games', label: 'Kasino', href: '/casino', icon: Gamepad2 },
  { key: 'bets', label: 'Bets Zangu', href: '/account#bets-history', icon: ClipboardList },
  { key: 'account', label: 'Akaunti', href: '/account', icon: UserRound },
]

function activeKeyFor(pathname: string, tab: string | null): NavKey | null {
  if (pathname === '/account') return 'account'
  if (pathname === '/casino') return 'games'
  if (pathname !== '/') return null
  return tab === 'live' || tab === 'sports' ? null : 'home'
}

// Label spans set suppressHydrationWarning: the language provider translates DOM text before this Suspense boundary hydrates.
const itemClass = 'relative flex min-w-0 flex-col items-center justify-center gap-1'
const labelClass = (active: boolean) => `text-[10px] leading-none sm:text-[11px] ${active ? 'font-bold text-up' : 'font-medium text-muted-foreground'}`

function ActiveBar() {
  return <span className="absolute left-1/2 top-0 h-[3px] w-5 -translate-x-1/2 rounded-full bg-up" aria-hidden="true" />
}

export function BottomNav() {
  const pathname = usePathname()
  const tab = useSearchParams().get('tab')
  const [betsOpen, setBetsOpen] = useState(false)
  const closeBets = useCallback(() => setBetsOpen(false), [])
  const activeKey = activeKeyFor(pathname, tab)
  const onHome = pathname === '/'

  // Never mount the customer betting sheet while inspecting another account.
  if (pathname.startsWith('/elly/users/')) return null

  function switchHomeTab(event: MouseEvent<HTMLAnchorElement>, item: NavItem) {
    if (!onHome || item.href.startsWith('/account') || item.key === 'games') return
    event.preventDefault()
    if (item.key === 'menu') {
      window.dispatchEvent(new Event(OPEN_MENU_EVENT))
      return
    }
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
      <nav className="fixed inset-x-0 bottom-0 z-50 grid h-[calc(4rem+env(safe-area-inset-bottom))] grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_16px_rgb(0_0_0/0.07)]" aria-label="Urambazaji wa chini">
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
