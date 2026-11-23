'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AdminUsersPanel from '@/components/admin-users-panel'
import AdminPaymentsPanel from '@/components/admin-payments-panel'
import AdminWalletPanel from '@/components/admin-wallet-panel'
import AdminPromoPanel from '@/components/admin-promo-panel'

export type AdminUser = {
  id: string
  phone: string
  username: string
  displayName: string
  createdAt: string
  kycStatus: string
  ageVerified: boolean
  balance: number
  bannedUntil: string | null
}
export type AdminDeposit = { id: string; user_id: string; amount_tzs: number; status: string; created_at: string; provider_reference: string | null }
export type AdminWithdrawal = { id: string; user_id: string; amount_tzs: number; status: string; created_at: string; phone: string; provider: string; recipient_name: string; provider_reference: string | null }
export type AdminPromo = { code: string; active: boolean; created_at: string }
export type AdminAuditRow = { id: string; action: string; target_user_id: string | null; details: Record<string, unknown>; created_at: string }

type Tab = 'users' | 'payments' | 'wallet' | 'promos'

export default function AdminDashboard({ adminPhone, users, deposits, withdrawals, promos, audit }: {
  adminPhone: string
  users: AdminUser[]
  deposits: AdminDeposit[]
  withdrawals: AdminWithdrawal[]
  promos: AdminPromo[]
  audit: AdminAuditRow[]
}) {
  const [tab, setTab] = useState<Tab>('users')
  const router = useRouter()
  const pendingWithdrawals = withdrawals.filter((item) => item.status === 'pending_admin').length

  async function signOut() {
    await createClient().auth.signOut()
    router.replace('/')
    router.refresh()
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'users', label: 'Watumiaji' },
    { id: 'payments', label: `Malipo${pendingWithdrawals ? ` (${pendingWithdrawals})` : ''}` },
    { id: 'wallet', label: 'Ongeza salio' },
    { id: 'promos', label: 'Promo codes' },
  ]

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-8 pb-16 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <a href="/" className="text-sm font-black tracking-wide">LAGO<span className="text-primary">BET</span></a>
          <p className="mt-3 text-xs font-bold uppercase tracking-[0.16em] text-primary">Admin · /elly</p>
          <h1 className="mt-1 text-3xl font-black">Uendeshaji wa Lagobet</h1>
          <p className="mt-1 text-sm text-muted-foreground">{adminPhone || 'Admin ameingia'}</p>
        </div>
        <button type="button" onClick={signOut} className="rounded-lg border border-border px-4 py-2.5 text-sm font-bold">Toka</button>
      </header>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Sehemu za admin" role="group">
        {tabs.map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id} onClick={() => setTab(item.id)} className={`rounded-lg px-4 py-2.5 text-sm font-bold ${tab === item.id ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground'}`}>{item.label}</button>)}
      </nav>

      <section className="mt-6" aria-live="polite">
        {tab === 'users' && <AdminUsersPanel users={users} audit={audit} />}
        {tab === 'payments' && <AdminPaymentsPanel deposits={deposits} withdrawals={withdrawals} users={users} />}
        {tab === 'wallet' && <AdminWalletPanel users={users} />}
        {tab === 'promos' && <AdminPromoPanel promos={promos} />}
      </section>
    </main>
  )
}
