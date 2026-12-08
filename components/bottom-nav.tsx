'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { Activity, ClipboardList, House, Ticket, UserRound, type LucideIcon } from 'lucide-react'
import MyBetsSheet from '@/components/my-bets-sheet'

type NavKey = 'home' | 'live' | 'betslip' | 'bets' | 'me'
type NavItem = { key: NavKey; label: string; href: string; icon: LucideIcon; scrollTargetId?: string }

const NAV_ITEMS: NavItem[] = [
  { key: 'home', label: 'Home', href: '/', icon: House },
  { key: 'live', label: 'Live', href: '/?tab=live', icon: Activity, scrollTargetId: 'matches' },
  { key: 'betslip', label: 'BETSLIP', href: '/?tab=betslip', icon: Ticket, scrollTargetId: 'bet-slip' },
  { key: 'bets', label: 'My Bets', href: '/account#bets-history', icon: ClipboardList },
  { key: 'me', label: 'Me', href: '/account', icon: UserRound },
]

let betslipCount = 0
const betslipListeners = new Set<() => void>()

export function setBetslipCount(count: number) {
  if (count === betslipCount) return
  betslipCount = count
  betslipListeners.forEach((listener) => listener())
}

function subscribeToBetslipCount(listener: () => void) {
  betslipListeners.add(listener)
  return () => {
    betslipListeners.delete(listener)
  }
}

function getBetslipCount() {
  return betslipCount
}

function getServerBetslipCount() {
  return 0
}

function activeKeyFor(pathname: string, tab: string | null): NavKey | null {
  if (pathname === '/account') return 'me'
  if (pathname !== '/') return null
  if (tab === 'live' || tab === 'betslip') return tab
  return 'home'
}

const navItemClass = 'flex flex-col items-center gap-1 rounded-lg py-1 text-xs font-bold transition'

export function BottomNav() {
  const pathname = usePathname()
  const tab = useSearchParams().get('tab')
  const count = useSyncExternalStore(subscribeToBetslipCount, getBetslipCount, getServerBetslipCount)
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
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-background/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden" aria-label="Urambazaji wa chini">
        {NAV_ITEMS.map((item) => {
          const active = activeKey === item.key
          const Icon = item.icon

          if (item.key === 'bets') {
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setBetsOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={betsOpen}
                className={`${navItemClass} text-muted-foreground`}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            )
          }

          const onClick = (event: MouseEvent<HTMLAnchorElement>) => switchHomeTab(event, item)

          if (item.key === 'betslip') {
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onClick}
                aria-current={active ? 'page' : undefined}
                aria-label={`Betslip, machaguo ${count}`}
                className="relative -mt-7 flex flex-col items-center gap-1 text-xs font-black text-primary"
              >
                <span className={`relative grid size-14 place-items-center rounded-full ring-4 ring-background ${active ? 'bg-primary text-primary-foreground' : 'bg-card text-primary'}`}>
                  <Icon size={22} aria-hidden="true" />
                  {count > 0 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-foreground text-xs text-background">{count}</span>}
                </span>
                <span>{item.label}</span>
              </Link>
            )
          }

          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={onClick}
              aria-current={active ? 'page' : undefined}
              className={`${navItemClass} ${active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
      <MyBetsSheet open={betsOpen} onClose={closeBets} />
    </>
  )
}
