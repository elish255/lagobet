'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminAuditRow, AdminUser } from '@/components/admin-dashboard'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const date = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium' })
type Review = { status: string; ageVerified: boolean; reason: string }

export default function AdminUsersPanel({ users, audit }: { users: AdminUser[]; audit: AdminAuditRow[] }) {
  const [search, setSearch] = useState('')
  const [reviews, setReviews] = useState<Record<string, Review>>({})
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const router = useRouter()
  const filteredUsers = users.filter((user) => `${user.phone} ${user.username} ${user.displayName}`.toLowerCase().includes(search.trim().toLowerCase()))

  function reviewFor(user: AdminUser): Review {
    return reviews[user.id] ?? { status: user.kycStatus, ageVerified: user.ageVerified, reason: '' }
  }

  function updateReview(userId: string, changes: Partial<Review>) {
    const user = users.find((item) => item.id === userId)
    if (!user) return
    setReviews((current) => ({ ...current, [userId]: { ...reviewFor(user), ...changes } }))
  }

  async function submitReview(event: FormEvent<HTMLFormElement>, user: AdminUser) {
    event.preventDefault()
    const review = reviewFor(user)
    setBusyId(user.id)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/kyc/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: review.status, ageVerified: review.ageVerified, reason: review.reason }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Uhakiki haukuhifadhiwa.')
      setMessage(`Uhakiki wa ${user.phone || user.username} umehifadhiwa.`)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Uhakiki haukuhifadhiwa.')
    } finally {
      setBusyId('')
    }
  }

  async function setBanned(user: AdminUser, banned: boolean) {
    const confirmed = window.confirm(banned ? 'Unataka kusimamisha akaunti hii?' : 'Unataka kurejesha akaunti hii?')
    if (!confirmed) return
    setBusyId(user.id)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/ban/${encodeURIComponent(user.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ banned, reason: banned ? 'Imesimamishwa na admin baada ya ukaguzi.' : 'Imerejeshwa na admin baada ya ukaguzi.' }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Hali ya akaunti haikubadilishwa.')
      setMessage(banned ? 'Akaunti imesimamishwa.' : 'Akaunti imerejeshwa.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Hali ya akaunti haikubadilishwa.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 className="text-xl font-black">Watumiaji</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Orodha inaonyesha watumiaji 100 wa hivi karibuni. KYC inaidhinishwa tu baada ya kukagua uthibitisho nje ya fomu hii.</p></div>
          <label className="flex flex-col gap-2 text-sm font-semibold">Tafuta namba au username<input value={search} onChange={(event) => setSearch(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-72" /></label>
        </div>
        {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">{message}</p>}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="px-3 py-3 font-semibold">Akaunti</th><th scope="col" className="px-3 py-3 font-semibold">Salio</th><th scope="col" className="px-3 py-3 font-semibold">KYC / umri</th><th scope="col" className="px-3 py-3 font-semibold">Imefunguliwa</th><th scope="col" className="px-3 py-3 font-semibold">Usimamizi</th></tr></thead>
            <tbody>
              {filteredUsers.map((user) => {
                const review = reviewFor(user)
                const banned = user.bannedUntil && new Date(user.bannedUntil) > new Date()
                return <tr key={user.id} className="border-b border-border align-top">
                  <td className="px-3 py-4"><p className="font-bold">{user.phone || 'Namba haipo'}</p><p className="mt-1 text-muted-foreground">@{user.username || '—'} · {user.displayName}</p>{banned && <p className="mt-1 font-semibold">Akaunti imesimamishwa</p>}</td>
                  <td className="px-3 py-4 font-bold">{money(user.balance)}</td>
                  <td className="px-3 py-4"><p className="capitalize">{user.kycStatus}</p><p className="mt-1 text-muted-foreground">Umri: {user.ageVerified ? 'imethibitishwa' : 'haujathibitishwa'}</p></td>
                  <td className="px-3 py-4 text-muted-foreground">{date(user.createdAt)}</td>
                  <td className="px-3 py-4">
                    <details className="min-w-56">
                      <summary className="cursor-pointer font-bold text-primary">KYC na akaunti</summary>
                      <form className="mt-3 flex flex-col gap-3" onSubmit={(event) => submitReview(event, user)}>
                        <label className="flex flex-col gap-1 text-xs font-semibold">Hali ya KYC<select value={review.status} onChange={(event) => updateReview(user.id, { status: event.target.value })} className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm"><option value="pending">Inasubiri</option><option value="approved">Imethibitishwa</option><option value="rejected">Imekataliwa</option></select></label>
                        <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" checked={review.ageVerified} onChange={(event) => updateReview(user.id, { ageVerified: event.target.checked })} className="mt-0.5 size-4 accent-primary" /><span>Nimekagua nyaraka na kuthibitisha umri wa miaka 18+</span></label>
                        <label className="flex flex-col gap-1 text-xs font-semibold">Sababu<textarea minLength={5} maxLength={250} required value={review.reason} onChange={(event) => updateReview(user.id, { reason: event.target.value })} className="min-h-16 rounded-lg border border-border bg-background p-2 text-sm" /></label>
                        <button type="submit" disabled={busyId === user.id} className="min-h-10 rounded-lg bg-primary px-3 text-sm font-black text-primary-foreground disabled:opacity-60">Hifadhi uhakiki</button>
                      </form>
                      <button type="button" disabled={busyId === user.id} onClick={() => setBanned(user, !banned)} className="mt-3 min-h-10 w-full rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-60">{banned ? 'Rejesha akaunti' : 'Simamisha akaunti'}</button>
                    </details>
                  </td>
                </tr>
              })}
              {filteredUsers.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">Hakuna akaunti inayolingana na utafutaji.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-black">Kumbukumbu za admin</h2>
        {audit.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Bado hakuna hatua za admin.</p> : <ul className="mt-3 divide-y divide-border">{audit.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-bold">{item.action.replaceAll('_', ' ')}</p><p className="mt-1 text-sm text-muted-foreground">{item.target_user_id ? `Akaunti: ${item.target_user_id}` : 'Hatua ya mfumo'}</p></div><time className="text-sm text-muted-foreground">{date(item.created_at)}</time></li>)}</ul>}
      </section>
    </div>
  )
}
