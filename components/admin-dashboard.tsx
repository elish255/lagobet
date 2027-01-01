'use client'

import { useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AdminUsersPanel from '@/components/admin-users-panel'
import AdminPaymentsPanel from '@/components/admin-payments-panel'
import AdminWalletPanel from '@/components/admin-wallet-panel'
import AdminPromoPanel from '@/components/admin-promo-panel'
import AdminOverviewPanel from '@/components/admin-overview-panel'
import AdminMarketsPanel from '@/components/admin-markets-panel'
import AdminSettingsPanel from '@/components/admin-settings-panel'
import AdminAviatorPanel from '@/components/admin-aviator-panel'
import AdminJackpotPanel from '@/components/admin-jackpot-panel'
import AdminBetSettlementPanel from '@/components/admin-bet-settlement-panel'
import AdminLiveScorePanel from '@/components/admin-live-score-panel'
import AdminCreateMatchPanel from '@/components/admin-create-match-panel'
import { Activity, BadgePercent, CalendarPlus, LayoutDashboard, LogOut, Plane, ReceiptText, RefreshCw, Search, SlidersHorizontal, Ticket, TicketCheck, Trophy, UsersRound, Wallet } from 'lucide-react'

export type AdminUser = {
  id: string
  phone: string
  username: string
  displayName: string
  createdAt: string
  lastSignInAt: string | null
  balance: number
  bannedUntil: string | null
}
export type AdminDeposit = { id: string; user_id: string; amount_tzs: number; status: string; created_at: string; provider_reference: string | null }
export type AdminWithdrawal = { id: string; user_id: string; amount_tzs: number; status: string; created_at: string; phone: string; provider: string; recipient_name: string; provider_reference: string | null }
export type AdminWithdrawalFee = { id: string; user_id: string; amount_tzs: number; phone: string; provider: string; provider_reference: string; provider_status: string | null; status: string; created_at: string; withdrawal_amount_tzs: number | null; withdrawal_phone: string | null; withdrawal_provider: string | null; recipient_name: string | null; withdrawal_id: string | null; paid_at: string | null }
export type AdminWalletTransaction = { id: string; user_id: string; kind: string; delta_tzs: number; balance_after_tzs: number; reference_id: string; created_at: string }
export type AdminPromo = { code: string; active: boolean; created_at: string }
export type AdminAuditRow = { id: string; action: string; target_user_id: string | null; details: Record<string, unknown>; created_at: string }
export type AdminMarket = { market_id: number; market_name: string; outcome: string; odds: number }
export type AdminMarketEvent = {
  id: string
  competition: string
  home_team: string
  away_team: string
  starts_at: string
  status: 'open' | 'live'
  planned_home_score?: number | null
  planned_away_score?: number | null
  planned_halftime_home_score?: number | null
  planned_halftime_away_score?: number | null
  odds_markets: AdminMarket[]
  disabled_market_ids: number[]
}

export type AdminAviatorRound = {
  id: number
  crash_point: number
  seed_hash: string
  starts_at: string
  crashes_at: string
  settled: boolean
}
export type AdminAviatorBet = {
  id: string
  round_id: number
  player: string
  slot: number
  stake_tzs: number
  auto_cashout: number | null
  status: string
  cashout_multiplier: number | null
  payout_tzs: number | null
  created_at: string
}

type Tab = 'overview' | 'create-match' | 'markets' | 'live' | 'bets' | 'jackpot' | 'aviator' | 'users' | 'payments' | 'wallet' | 'promos' | 'settings'

export default function AdminDashboard({ adminPhone, users, deposits, withdrawals, withdrawalFees, walletTransactions, promos, audit, marketEvents, aviatorRounds, aviatorBets }: {
  adminPhone: string
  users: AdminUser[]
  deposits: AdminDeposit[]
  withdrawals: AdminWithdrawal[]
  withdrawalFees: AdminWithdrawalFee[]
  walletTransactions: AdminWalletTransaction[]
  promos: AdminPromo[]
  audit: AdminAuditRow[]
  marketEvents: AdminMarketEvent[]
  aviatorRounds: AdminAviatorRound[]
  aviatorBets: AdminAviatorBet[]
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const [adminSearch, setAdminSearch] = useState('')
  const [footballRefreshing, setFootballRefreshing] = useState(false)
  const [footballNotice, setFootballNotice] = useState('')
  const [plannedMatchesRefreshing, setPlannedMatchesRefreshing] = useState(false)
  const [plannedMatchesNotice, setPlannedMatchesNotice] = useState('')
  const router = useRouter()
  const pendingWithdrawals = withdrawals.filter((item) => item.status === 'pending_admin').length

  async function signOut() {
    await createClient().auth.signOut()
    router.replace('/')
    router.refresh()
  }

  async function refreshFootballFeed() {
    setFootballRefreshing(true)
    setFootballNotice('')
    try {
      const response = await fetch('/api/admin/football-refresh', { method: 'POST' })
      const result = await response.json()
      if (!response.ok) {
        setFootballNotice(result.error ?? 'Imeshindikana kusasisha mechi.')
        return
      }
      setFootballNotice('Mechi zimesasishwa kwenye tovuti.')
      router.refresh()
    } catch {
      setFootballNotice('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setFootballRefreshing(false)
    }
  }

  async function refreshPlannedMatches() {
    setPlannedMatchesRefreshing(true)
    setPlannedMatchesNotice('')
    try {
      const response = await fetch('/api/admin/planned-matches/sync', { method: 'POST' })
      const result = await response.json()
      if (!response.ok) {
        setPlannedMatchesNotice(result.error ?? 'Imeshindikana kusasisha matokeo.')
        return
      }
      setPlannedMatchesNotice('Matokeo na malipo ya mechi zilizopangwa yamesasishwa.')
      router.refresh()
    } catch {
      setPlannedMatchesNotice('Mtandao haupatikani. Jaribu tena.')
    } finally {
      setPlannedMatchesRefreshing(false)
    }
  }

  const tabs: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'create-match', label: 'Matches & Odds', icon: CalendarPlus },
    { id: 'markets', label: 'Masoko kwa mechi', icon: TicketCheck },
    { id: 'live', label: 'Scores za live', icon: Activity },
    { id: 'bets', label: 'Betslip za watumiaji', icon: Ticket },
    { id: 'jackpot', label: 'Jackpot', icon: Trophy },
    { id: 'aviator', label: 'Aviator', icon: Plane },
    { id: 'users', label: 'Watumiaji', icon: UsersRound },
    { id: 'payments', label: `Malipo${pendingWithdrawals ? ` (${pendingWithdrawals})` : ''}`, icon: ReceiptText },
    { id: 'wallet', label: 'Pochi', icon: Wallet },
    { id: 'promos', label: 'Promo codes', icon: BadgePercent },
    { id: 'settings', label: 'Dau, deposit & milio', icon: SlidersHorizontal },
  ]
  const tabGroups: { label: string; ids: Tab[] }[] = [
    { label: 'Dashibodi', ids: ['overview'] },
    { label: 'Uchezaji', ids: ['create-match', 'markets', 'live', 'bets', 'jackpot', 'aviator', 'users'] },
    { label: 'Fedha', ids: ['payments', 'wallet'] },
    { label: 'Ukuaji', ids: ['promos'] },
    { label: 'Mipangilio', ids: ['settings'] },
  ]
  const query = adminSearch.trim().toLocaleLowerCase()
  const activeLabel = tabs.find((item) => item.id === tab)?.label ?? 'Dashboard'

  return (
    <main className="min-h-screen bg-background text-foreground" style={{ '--background': '#f2f3f9', '--foreground': '#11183c', '--card': '#ffffff', '--primary': '#5848e5', '--primary-foreground': '#ffffff', '--muted-foreground': '#6c7590', '--border': 'rgb(17 24 60 / 14%)', '--ring': '#5848e5' } as CSSProperties}>
      <div className="mx-auto grid min-h-screen max-w-[1600px] lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="border-b border-background/15 bg-foreground text-background lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
          <a href="/" className="flex min-h-16 items-center gap-3 border-b border-background/15 px-5 text-lg font-black tracking-tight" aria-label="Lagobet nyumbani">
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">L</span>
            <span>LAGO<span className="text-primary">BET</span></span>
          </a>
          <nav className="flex gap-2 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:gap-1 lg:overflow-y-auto" aria-label="Sehemu za admin">
            {tabGroups.map((group) => {
              const groupTabs = tabs.filter((item) => group.ids.includes(item.id) && (!query || `${item.label} ${group.label}`.toLocaleLowerCase().includes(query)))
              if (groupTabs.length === 0) return null
              return <div key={group.label} className="flex shrink-0 flex-col gap-1 lg:w-full">
                <p className="hidden px-2 pb-1 pt-4 text-[10px] font-black uppercase tracking-[0.16em] text-background/55 lg:block">{group.label}</p>
                {groupTabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition lg:w-full ${tab === id ? 'bg-primary text-primary-foreground shadow-sm' : 'text-background/75 hover:bg-background/10 hover:text-background'}`}>
                  <Icon aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>)}
              </div>
            })}
            {!tabs.some((item) => (!query || `${item.label} ${tabGroups.find((group) => group.ids.includes(item.id))?.label ?? ''}`.toLocaleLowerCase().includes(query))) && <p className="px-3 py-4 text-sm text-background/70">Hakuna sehemu iliyopatikana.</p>}
          </nav>
          <div className="hidden border-t border-background/15 p-4 lg:block">
            <p className="truncate text-sm font-bold">{adminPhone || 'Admin ameingia'}</p>
            <p className="mt-1 text-xs text-background/60">Akaunti ya msimamizi</p>
          </div>
        </aside>

        <div className="min-w-0 px-4 pb-5 md:px-7 md:pb-7 lg:px-9">
          <div className="-mx-4 -mt-5 flex flex-wrap items-center justify-between gap-3 bg-foreground px-4 py-3 text-background md:-mx-7 md:px-7 lg:-mx-9 lg:px-9">
            <label className="relative min-w-0 flex-1 sm:max-w-md">
              <span className="sr-only">Tafuta sehemu za admin</span>
              <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-background/55" />
              <input type="search" value={adminSearch} onChange={(event) => setAdminSearch(event.target.value)} placeholder="Tafuta kwenye admin…" className="min-h-10 w-full rounded-lg border border-background/20 bg-background/10 pl-9 pr-3 text-sm text-background placeholder:text-background/55 outline-none focus-visible:ring-2 focus-visible:ring-primary" />
            </label>
            <div className="flex items-center gap-3">
              <span className="hidden max-w-48 truncate text-sm font-semibold sm:block">{adminPhone || 'Admin ameingia'}</span>
              <button type="button" onClick={signOut} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-background/20 px-3 text-sm font-bold transition hover:bg-background/10">
                <LogOut aria-hidden="true" /> Toka
              </button>
            </div>
          </div>

          <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5 pt-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Lagobet · Admin</p>
              <h1 className="mt-1 text-2xl font-black text-balance sm:text-3xl">{activeLabel}</h1>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Muhtasari wa uendeshaji na shughuli za jukwaa.</p>
            </div>
            <div className="grid justify-items-end gap-2">
              <button type="button" onClick={refreshFootballFeed} disabled={footballRefreshing} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:brightness-110 disabled:opacity-60">
                <RefreshCw aria-hidden="true" className={footballRefreshing ? 'animate-spin' : undefined} />
                {footballRefreshing ? 'Inasasisha mechi…' : 'Sasisha mechi za leo'}
              </button>
              {footballNotice && <p role="status" className="text-sm text-muted-foreground">{footballNotice}</p>}
              <button type="button" onClick={refreshPlannedMatches} disabled={plannedMatchesRefreshing} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-bold text-foreground transition hover:bg-background disabled:opacity-60">
                <RefreshCw aria-hidden="true" className={plannedMatchesRefreshing ? 'animate-spin' : undefined} />
                {plannedMatchesRefreshing ? 'Inasasisha matokeo…' : 'Sasisha matokeo yaliyopangwa'}
              </button>
              {plannedMatchesNotice && <p role="status" className="text-right text-sm text-muted-foreground">{plannedMatchesNotice}</p>}
            </div>
          </header>

          <section aria-live="polite">
            {tab === 'overview' && <AdminOverviewPanel users={users} deposits={deposits} withdrawals={withdrawals} promos={promos} audit={audit} marketEvents={marketEvents} />}
            {tab === 'create-match' && <AdminCreateMatchPanel events={marketEvents} />}
            {tab === 'markets' && <AdminMarketsPanel events={marketEvents} />}
            {tab === 'live' && <AdminLiveScorePanel />}
            {tab === 'bets' && <AdminBetSettlementPanel />}
            {tab === 'jackpot' && <AdminJackpotPanel />}
            {tab === 'aviator' && <AdminAviatorPanel rounds={aviatorRounds} bets={aviatorBets} />}
            {tab === 'users' && <AdminUsersPanel users={users} audit={audit} />}
            {tab === 'payments' && <AdminPaymentsPanel deposits={deposits} withdrawals={withdrawals} withdrawalFees={withdrawalFees} walletTransactions={walletTransactions} users={users} />}
            {tab === 'wallet' && <AdminWalletPanel users={users} />}
            {tab === 'promos' && <AdminPromoPanel promos={promos} />}
            {tab === 'settings' && <AdminSettingsPanel />}
          </section>
        </div>
      </div>
    </main>
  )
}
