'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminUser } from '@/components/admin-dashboard'
import { MAX_ADMIN_WALLET_ADJUSTMENT_TZS } from '@/lib/wallet'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`

export default function AdminWalletPanel({ users }: { users: AdminUser[] }) {
  const [userId, setUserId] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const router = useRouter()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, amount: Number(amount), reason, idempotencyKey: crypto.randomUUID() }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Salio halikuongezwa.')
      setMessage(`Salio limeongezwa kwa akaunti iliyochaguliwa. Rejea: ${result.adjustmentId}`)
      setAmount('')
      setReason('')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Salio halikuongezwa.')
    } finally {
      setBusy(false)
    }
  }

  const selectedUser = users.find((item) => item.id === userId)

  return (
    <section className="max-w-2xl rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-black">Ongeza salio la pochi</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Kiasi kitaingia moja kwa moja kwenye balance ya mtumiaji. Kila ongezeko huhifadhiwa kwenye ledger na audit log; hatua hii haiwezi kufutwa kwa fomu hii. Kikomo cha kuongeza ni {money(MAX_ADMIN_WALLET_ADJUSTMENT_TZS)} kwa muamala.</p>
      <form className="mt-6 flex flex-col gap-4" onSubmit={submit}>
        <label className="flex flex-col gap-2 text-sm font-semibold">Akaunti<select required value={userId} onChange={(event) => setUserId(event.target.value)} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm"><option value="">Chagua mtumiaji</option>{users.map((item) => <option key={item.id} value={item.id}>{item.phone || item.username || item.id} · {item.displayName} · {money(item.balance)}</option>)}</select></label>
        <label className="flex flex-col gap-2 text-sm font-semibold">Kiasi cha kuongeza (TZS)<input type="number" inputMode="numeric" min="1" max={MAX_ADMIN_WALLET_ADJUSTMENT_TZS} step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" /></label>
        <label className="flex flex-col gap-2 text-sm font-semibold">Sababu<textarea minLength={5} maxLength={250} required value={reason} onChange={(event) => setReason(event.target.value)} className="min-h-24 rounded-lg border border-border bg-background p-3 text-sm" /></label>
        {selectedUser && <p className="rounded-lg border border-border bg-background p-3 text-sm">Salio la sasa: <strong>{money(selectedUser.balance)}</strong></p>}
        {message && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{message}</p>}
        <button type="submit" disabled={busy || users.length === 0} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{busy ? 'Inahifadhi…' : 'Ongeza kwenye balance'}</button>
      </form>
    </section>
  )
}
