'use client'

import { useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AdminUsersPanel from '@/components/admin-users-panel'
import AdminPaymentsPanel from '@/components/admin-payments-panel'
import AdminWalletPanel from '@/components/admin-wallet-panel'
import AdminPromoPanel from '@/components/admin-promo-panel'
import AdminOverviewPanel from '@/components/admin-overview-panel'
import { BadgePercent, LayoutDashboard, LogOut, ReceiptText, UsersRound, Wallet } from 'lucide-react'

export type AdminUser = {
  id: string
  phone: string
  username: string
  displayName: string
  createdAt: string
  balance: number
  bannedUntil: string | null
}
export type AdminDeposit = { id: string; user_id: string; amount_tzs: number; status: string; created_at: string; provider_reference: string | null }
export type AdminWithdrawal = { id: string; user_id: string; amount_tzs: number; status: string; created_at: string; phone: string; provider: string; recipient_name: string; provider_reference: string | null }
export type AdminPromo = { code: string; active: boolean; created_at: string }
export type AdminAuditRow = { id: string; action: string; target_user_id: string | null; details: Record<string, unknown>; created_at: string }

type Tab = 'overview' | 'users' | 'payments' | 'wallet' | 'promos'

export default function AdminDashboard({ adminPhone, users, deposits, withdrawals, promos, audit }: {
  adminPhone: string
  users: AdminUser[]
  deposits: AdminDeposit[]
  withdrawals: AdminWithdrawal[]
  promos: AdminPromo[]
  audit: AdminAuditRow[]
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const router = useRouter()
  const pendingWithdrawals = withdrawals.filter((item) => item.status === 'pending_admin').length

  async function signOut() {
    await createClient().auth.signOut()
    router.replace('/')
    router.refresh()
  }

  const tabs: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'Watumiaji', icon: UsersRound },
    { id: 'payments', label: `Malipo${pendingWithdrawals ? ` (${pendingWithdrawals})` : ''}`, icon: ReceiptText },
    { id: 'wallet', label: 'Pochi', icon: Wallet },
    { id: 'promos', label: 'Promo codes', icon: BadgePercent },
  ]
  const activeLabel = tabs.find((item) => item.id === tab)?.label ?? 'Dashboard'

  return (
    <main className="min-h-screen bg-background text-foreground" style={{ '--background': '#f4f5f9', '--foreground': '#283245', '--card': '#ffffff', '--primary': '#574be2', '--primary-foreground': '#ffffff', '--muted-foreground': '#697487', '--border': 'rgb(40 50 69 / 14%)', '--ring': '#574be2' } as CSSProperties}>
      <div className="mx-auto grid min-h-screen max-w-[1600px] lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="border-b border-background/15 bg-foreground text-background lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
          <a href="/" className="flex min-h-16 items-center gap-3 border-b border-background/15 px-5 text-lg font-black tracking-tight" aria-label="Lagobet nyumbani">
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">L</span>
            <span>LAGO<span className="text-primary">BET</span></span>
          </a>
          <div className="px-5 pb-2 pt-5 text-[11px] font-black uppercase tracking-[0.16em] text-background/60">Usimamizi</div>
          <nav className="flex gap-2 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col" aria-label="Sehemu za admin">
            {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-sm font-bold transition lg:w-full ${tab === id ? 'bg-primary text-primary-foreground' : 'text-background/75 hover:bg-background/10 hover:text-background'}`}>
              <Icon aria-hidden="true" />
              <span className="truncate">{label}</span>
            </button>)}
          </nav>
          <div className="hidden border-t border-background/15 p-4 lg:block">
            <p className="truncate text-sm font-bold">{adminPhone || 'Admin ameingia'}</p>
            <p className="mt-1 text-xs text-background/60">Akaunti ya msimamizi</p>
          </div>
        </aside>

        <div className="min-w-0 px-4 py-5 md:px-7 md:py-7 lg:px-9">
          <header className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Lagobet · Admin</p>
              <h1 className="mt-1 text-2xl font-black sm:text-3xl">{activeLabel}</h1>
              <p className="mt-1 text-sm text-muted-foreground">Muhtasari wa uendeshaji na shughuli za jukwaa.</p>
            </div>
            <button type="button" onClick={signOut} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-bold transition hover:bg-card">
              <LogOut aria-hidden="true" /> Toka
            </button>
          </header>

          <section aria-live="polite">
            {tab === 'overview' && <AdminOverviewPanel users={users} deposits={deposits} withdrawals={withdrawals} promos={promos} audit={audit} />}
            {tab === 'users' && <AdminUsersPanel users={users} audit={audit} />}
            {tab === 'payments' && <AdminPaymentsPanel deposits={deposits} withdrawals={withdrawals} users={users} />}
            {tab === 'wallet' && <AdminWalletPanel users={users} />}
            {tab === 'promos' && <AdminPromoPanel promos={promos} />}
          </section>
        </div>
      </div>
    </main>
  )
}
