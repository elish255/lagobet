'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminPromo } from '@/components/admin-dashboard'

const date = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium' })

export default function AdminPromoPanel({ promos }: { promos: AdminPromo[] }) {
  const [code, setCode] = useState('')
  const [busyCode, setBusyCode] = useState('')
  const [message, setMessage] = useState('')
  const router = useRouter()

  async function createCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusyCode('new')
    setMessage('')
    try {
      const response = await fetch('/api/admin/promos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Promo code haikuundwa.')
      setCode('')
      setMessage('Promo code imeundwa. Bonus ya TZS 15,000 huongezwa baada ya deposit ya kwanza ya angalau TZS 50,000.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Promo code haikuundwa.')
    } finally {
      setBusyCode('')
    }
  }

  async function setActive(item: AdminPromo) {
    setBusyCode(item.code)
    setMessage('')
    try {
      const response = await fetch('/api/admin/promos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: item.code, active: !item.active }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Promo code haikusasishwa.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Promo code haikusasishwa.')
    } finally {
      setBusyCode('')
    }
  }

  return (
    <section className="max-w-3xl rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-black">Promo codes</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Msimbo ulio active huongezwa kwenye akaunti mpya. Bonus ya TZS 15,000 huingia baada ya deposit ya kwanza iliyothibitishwa ya TZS 50,000 au zaidi.</p>
      <form className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={createCode}>
        <label className="flex flex-1 flex-col gap-2 text-sm font-semibold">Msimbo mpya<input required minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]{3,32}" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm uppercase" /></label>
        <button type="submit" disabled={busyCode === 'new'} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{busyCode === 'new' ? 'Inahifadhi…' : 'Unda code'}</button>
      </form>
      {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{message}</p>}
      {promos.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">Bado hakuna promo code.</p> : <ul className="mt-5 divide-y divide-border">{promos.map((item) => <li key={item.code} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-black tracking-wide">{item.code}</p><p className="mt-1 text-sm text-muted-foreground">Imeundwa {date(item.created_at)}</p></div><div className="flex items-center gap-3"><span className="rounded-lg border border-border px-3 py-2 text-sm capitalize">{item.active ? 'active' : 'imezimwa'}</span><button type="button" disabled={busyCode === item.code} onClick={() => setActive(item)} className="rounded-lg border border-border px-3 py-2 text-sm font-bold disabled:opacity-60">{item.active ? 'Zima' : 'Washa'}</button></div></li>)}</ul>}
    </section>
  )
}
