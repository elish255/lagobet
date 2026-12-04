'use client'

import type { AdminAuditRow, AdminDeposit, AdminPromo, AdminUser, AdminWithdrawal } from '@/components/admin-dashboard'
import { ArrowDownToLine, ArrowUpFromLine, BadgePercent, CalendarDays, LockKeyhole, TicketCheck, UsersRound, UserRoundCheck } from 'lucide-react'
import type { AdminMarketEvent } from '@/components/admin-dashboard'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const date = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' })

export default function AdminOverviewPanel({ users, deposits, withdrawals, promos, audit, marketEvents }: {
  users: AdminUser[]
  deposits: AdminDeposit[]
  withdrawals: AdminWithdrawal[]
  promos: AdminPromo[]
  audit: AdminAuditRow[]
  marketEvents: AdminMarketEvent[]
}) {
  const activeUsers = users.filter((user) => !user.bannedUntil || new Date(user.bannedUntil).getTime() <= Date.now()).length
  const marketCounts = marketEvents.reduce((counts, event) => {
    const marketIds = new Set((event.odds_markets ?? []).map((market) => market.market_id))
    const disabledIds = new Set(event.disabled_market_ids ?? [])
    counts.enabled += [...marketIds].filter((id) => !disabledIds.has(id)).length
    counts.disabled += [...marketIds].filter((id) => disabledIds.has(id)).length
    return counts
  }, { enabled: 0, disabled: 0 })
  const cards = [
    { label: 'Akaunti zilizopakiwa', value: users.length.toLocaleString('sw-TZ'), detail: 'Hadi akaunti 100 za karibuni', icon: UsersRound },
    { label: 'Akaunti zinazotumika', value: activeUsers.toLocaleString('sw-TZ'), detail: 'Kati ya akaunti zilizopakiwa', icon: UserRoundCheck },
    { label: 'Deposits zinazosubiri', value: deposits.filter((row) => ['pending', 'processing'].includes(row.status)).length.toLocaleString('sw-TZ'), detail: 'Kati ya deposits 100 za karibuni', icon: ArrowDownToLine },
    { label: 'Withdrawals zinazosubiri', value: withdrawals.filter((row) => row.status === 'pending_admin').length.toLocaleString('sw-TZ'), detail: 'Kati ya withdrawals 100 za karibuni', icon: ArrowUpFromLine },
    { label: 'Promo zinazotumika', value: promos.filter((row) => row.active).length.toLocaleString('sw-TZ'), detail: 'Jumla ya promo zilizo active', icon: BadgePercent },
    { label: 'Mechi zilizo wazi kwa dau', value: marketEvents.length.toLocaleString('sw-TZ'), detail: 'Mechi zijazo zilizo hai', icon: CalendarDays },
    { label: 'Masoko yanayopatikana', value: marketCounts.enabled.toLocaleString('sw-TZ'), detail: 'Kwa mechi zilizo wazi kwa dau', icon: TicketCheck },
    { label: 'Masoko yaliyofungwa', value: marketCounts.disabled.toLocaleString('sw-TZ'), detail: 'Kwa mechi zilizo wazi kwa dau', icon: LockKeyhole },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, detail, icon: Icon }) => (
          <article key={label} className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <p className="mt-2 text-3xl font-black tracking-tight">{value}</p>
              </div>
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><Icon aria-hidden="true" /></span>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">{detail}</p>
          </article>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5 shadow-sm" aria-labelledby="admin-recent-users">
          <div className="flex items-center justify-between gap-3">
            <div><h2 id="admin-recent-users" className="text-lg font-black">Watumiaji wa karibuni</h2><p className="mt-1 text-sm text-muted-foreground">Akaunti 5 za mwisho kati ya zilizopakiwa.</p></div>
            <UsersRound className="text-primary" aria-hidden="true" />
          </div>
          {users.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">Hakuna watumiaji waliopatikana.</p> : <ul className="mt-5 divide-y divide-border">{users.slice(0, 5).map((user) => (
            <li key={user.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0"><p className="truncate text-sm font-bold">{user.phone || user.displayName}</p><p className="mt-1 truncate text-xs text-muted-foreground">@{user.username || 'bila username'}</p></div>
              <span className="shrink-0 text-sm font-bold">{money(user.balance)}</span>
            </li>
          ))}</ul>}
        </section>

        <section className="rounded-xl border border-border bg-card p-5 shadow-sm" aria-labelledby="admin-recent-activity">
          <div className="flex items-center justify-between gap-3">
            <div><h2 id="admin-recent-activity" className="text-lg font-black">Shughuli za admin</h2><p className="mt-1 text-sm text-muted-foreground">Hatua za hivi karibuni zilizorekodiwa.</p></div>
            <span className="grid size-10 place-items-center rounded-lg bg-primary/15 text-primary" aria-hidden="true">{audit.length}</span>
          </div>
          {audit.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">Bado hakuna hatua zilizorekodiwa.</p> : <ul className="mt-5 divide-y divide-border">{audit.slice(0, 5).map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0"><p className="truncate text-sm font-bold">{item.action.replaceAll('_', ' ')}</p><p className="mt-1 truncate text-xs text-muted-foreground">{item.target_user_id ? `Akaunti ${item.target_user_id}` : 'Hatua ya mfumo'}</p></div>
              <time className="shrink-0 text-xs text-muted-foreground">{date(item.created_at)}</time>
            </li>
          ))}</ul>}
        </section>
      </div>
    </div>
  )
}
