'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminDeposit, AdminUser, AdminWalletTransaction, AdminWithdrawal, AdminWithdrawalFee } from '@/components/admin-dashboard'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const date = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' })

export default function AdminPaymentsPanel({ deposits, withdrawals, withdrawalFees, walletTransactions, users }: { deposits: AdminDeposit[]; withdrawals: AdminWithdrawal[]; withdrawalFees: AdminWithdrawalFee[]; walletTransactions: AdminWalletTransaction[]; users: AdminUser[] }) {
  const [view, setView] = useState<'withdrawals' | 'withdrawal-fees' | 'deposits' | 'wallet-transactions'>('withdrawals')
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const router = useRouter()
  const phoneById = new Map(users.map((user) => [user.id, user.phone || user.username || user.id]))

  async function markWithdrawalFeePaid(id: string) {
    if (!window.confirm('Thibitisha kuwa ada hii imepokelewa au imehakikiwa nje ya mfumo.')) return
    setBusyId(id)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/withdrawal-fees/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'paid' }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Ada haikuwekwa Paid.')
      setMessage(result.message ?? 'Ada imethibitishwa kuwa Paid.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Ada haikuwekwa Paid.')
    } finally {
      setBusyId('')
    }
  }

  async function processWithdrawal(id: string, action: 'approve' | 'paid' | 'reject') {
    if (action === 'approve' && !window.confirm('Idhinisha ombi hili bila kutuma fedha? Baada ya kumtumia mteja, weka Paid.')) return
    if (action === 'paid' && !window.confirm('Umemtumia mteja fedha hizi? Thibitisha kuwa hali iwe Paid.')) return
    if (action === 'reject' && reasons[id]?.trim().length < 5) {
      setMessage('Andika sababu ya kukataa ombi kabla ya kuendelea.')
      return
    }
    setBusyId(id)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/withdrawals/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: reasons[id] }),
      })
      const result = await response.json()
      if (!response.ok && response.status !== 202) throw new Error(result.error ?? 'Ombi halikushughulikiwa.')
      setMessage(result.message ?? (action === 'reject' ? 'Ombi limekataliwa na salio limerejeshwa.' : action === 'paid' ? 'Malipo yamethibitishwa kuwa Paid.' : 'Ombi limeidhinishwa. Tuma fedha kisha uweke Paid.'))
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Ombi halikushughulikiwa.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="text-xl font-black">Malipo</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Idhinisha ombi kwanza, mtumie mteja fedha mwenyewe, kisha uweke Paid. Kukataa ombi hurejesha kiasi kilichotengwa kwenye pochi.</p></div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Aina ya malipo">
          <button type="button" aria-pressed={view === 'withdrawals'} onClick={() => setView('withdrawals')} className={`rounded-lg px-4 py-2.5 text-sm font-bold ${view === 'withdrawals' ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'}`}>Withdrawals ({withdrawals.length})</button>
          <button type="button" aria-pressed={view === 'withdrawal-fees'} onClick={() => setView('withdrawal-fees')} className={`rounded-lg px-4 py-2.5 text-sm font-bold ${view === 'withdrawal-fees' ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'}`}>Ada za withdrawal ({withdrawalFees.length})</button>
          <button type="button" aria-pressed={view === 'deposits'} onClick={() => setView('deposits')} className={`rounded-lg px-4 py-2.5 text-sm font-bold ${view === 'deposits' ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'}`}>Deposits ({deposits.length})</button>
          <button type="button" aria-pressed={view === 'wallet-transactions'} onClick={() => setView('wallet-transactions')} className={`rounded-lg px-4 py-2.5 text-sm font-bold ${view === 'wallet-transactions' ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'}`}>Miamala ya pochi ({walletTransactions.length})</button>
        </div>
      </div>
      {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{message}</p>}

      {view === 'withdrawals' ? <div className="mt-5 flex flex-col gap-3">
        {withdrawals.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Hakuna maombi ya kutoa fedha.</p> : withdrawals.map((item) => <article key={item.id} className="rounded-lg border border-border bg-background p-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-lg font-black">{money(item.amount_tzs)}</p><p className="mt-1 text-sm text-muted-foreground">{phoneById.get(item.user_id) ?? item.user_id} · {item.phone} · {item.provider}</p><p className="mt-1 text-sm text-muted-foreground">{item.recipient_name} · {date(item.created_at)}</p>{item.provider_reference && <p className="mt-1 text-sm text-muted-foreground">Ref: {item.provider_reference}</p>}</div>
            <span className="rounded-lg border border-border px-3 py-2 text-sm font-semibold capitalize">{item.status.replaceAll('_', ' ')}</span>
          </div>
          {item.status === 'pending_admin' && <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-2 text-sm font-semibold">Sababu ya kukataa (ikihitajika)<input value={reasons[item.id] ?? ''} onChange={(event) => setReasons((current) => ({ ...current, [item.id]: event.target.value }))} maxLength={250} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm" /></label>
            <button type="button" disabled={busyId === item.id} onClick={() => processWithdrawal(item.id, 'approve')} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{busyId === item.id ? 'Inachakata…' : 'Approve'}</button>
            <button type="button" disabled={busyId === item.id} onClick={() => processWithdrawal(item.id, 'reject')} className="min-h-11 rounded-lg border border-border px-4 text-sm font-bold disabled:opacity-60">Kataa na rejesha</button>
          </div>}
          {item.status === 'approved' && <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-relaxed text-muted-foreground">Tuma fedha kwa mteja kupitia njia yako ya malipo, kisha bonyeza Paid kuthibitisha.</p>
            <button type="button" disabled={busyId === item.id} onClick={() => processWithdrawal(item.id, 'paid')} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-black text-primary-foreground disabled:opacity-60">{busyId === item.id ? 'Inachakata…' : 'Paid'}</button>
          </div>}
        </article>)}
      </div> : view === 'withdrawal-fees' ? <div className="mt-5 flex flex-col gap-3">
        {withdrawalFees.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Hakuna miamala ya ada za withdrawal.</p> : withdrawalFees.map((item) => <article key={item.id} className="rounded-lg border border-border bg-background p-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-lg font-black">Ada: {money(item.amount_tzs)}</p>
              <p className="mt-1 text-sm text-muted-foreground">User: {phoneById.get(item.user_id) ?? item.user_id} · {date(item.created_at)}</p>
              <p className="mt-1 text-sm text-muted-foreground">Malipo ya ada: {item.phone} · {item.provider}</p>
              {item.provider_reference && <p className="mt-1 break-all text-sm text-muted-foreground">Rejea: {item.provider_reference}</p>}
              {item.withdrawal_amount_tzs !== null && <p className="mt-2 text-sm font-bold">Withdrawal inayolipiwa: {money(item.withdrawal_amount_tzs)}</p>}
              {item.withdrawal_phone && <p className="mt-1 text-sm text-muted-foreground">Mpokeaji: {item.recipient_name ?? '—'} · {item.withdrawal_phone} · {item.withdrawal_provider ?? '—'}</p>}
              {item.paid_at && <p className="mt-1 text-sm text-muted-foreground">Imelipwa: {date(item.paid_at)}{item.provider_status === 'admin_paid' ? ' · Admin' : ''}</p>}
            </div>
            <span className="rounded-lg border border-border px-3 py-2 text-sm font-semibold capitalize">{item.status.replaceAll('_', ' ')}</span>
          </div>
          {(item.status === 'pending' || item.status === 'processing') && <button type="button" disabled={busyId === item.id} onClick={() => markWithdrawalFeePaid(item.id)} className="mt-4 min-h-11 rounded-lg bg-primary px-5 text-sm font-black text-primary-foreground disabled:opacity-60">{busyId === item.id ? 'Inachakata…' : 'Weka ada Paid'}</button>}
        </article>)}
      </div> : view === 'deposits' ? <div className="mt-5 overflow-x-auto">
        {deposits.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Hakuna deposits zilizorekodiwa.</p> : <table className="w-full min-w-[600px] border-collapse text-left text-sm">
          <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="px-3 py-3 font-semibold">Mteja</th><th scope="col" className="px-3 py-3 font-semibold">Kiasi</th><th scope="col" className="px-3 py-3 font-semibold">Hali</th><th scope="col" className="px-3 py-3 font-semibold">Tarehe</th><th scope="col" className="px-3 py-3 font-semibold">Rejea</th></tr></thead>
          <tbody>{deposits.map((item) => <tr key={item.id} className="border-b border-border"><td className="px-3 py-3">{phoneById.get(item.user_id) ?? item.user_id}</td><td className="px-3 py-3 font-bold">{money(item.amount_tzs)}</td><td className="px-3 py-3 capitalize">{item.status.replaceAll('_', ' ')}</td><td className="px-3 py-3 text-muted-foreground">{date(item.created_at)}</td><td className="px-3 py-3 text-muted-foreground">{item.provider_reference ?? '—'}</td></tr>)}</tbody>
        </table>}
      </div> : <div className="mt-5 overflow-x-auto">
        {walletTransactions.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Hakuna miamala ya pochi iliyorekodiwa.</p> : <table className="w-full min-w-[850px] border-collapse text-left text-sm">
          <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="px-3 py-3 font-semibold">Mtumiaji</th><th scope="col" className="px-3 py-3 font-semibold">Aina ya muamala</th><th scope="col" className="px-3 py-3 font-semibold">Mabadiliko</th><th scope="col" className="px-3 py-3 font-semibold">Salio baada</th><th scope="col" className="px-3 py-3 font-semibold">Rejea</th><th scope="col" className="px-3 py-3 font-semibold">Tarehe</th></tr></thead>
          <tbody>{walletTransactions.map((item) => <tr key={item.id} className="border-b border-border"><td className="px-3 py-3">{phoneById.get(item.user_id) ?? item.user_id}</td><td className="px-3 py-3">{item.kind.replaceAll('_', ' ')}</td><td className="px-3 py-3 font-bold">{money(item.delta_tzs)}</td><td className="px-3 py-3">{money(item.balance_after_tzs)}</td><td className="max-w-56 truncate px-3 py-3 text-muted-foreground" title={item.reference_id}>{item.reference_id}</td><td className="px-3 py-3 text-muted-foreground">{date(item.created_at)}</td></tr>)}</tbody>
        </table>}
      </div>}
    </section>
  )
}
