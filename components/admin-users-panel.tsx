'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminAuditRow, AdminUser } from '@/components/admin-dashboard'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const date = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium' })
export default function AdminUsersPanel({ users, audit }: { users: AdminUser[]; audit: AdminAuditRow[] }) {
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const router = useRouter()
  const filteredUsers = users.filter((user) => `${user.phone} ${user.username} ${user.displayName}`.toLowerCase().includes(search.trim().toLowerCase()))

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
          <div><h2 className="text-xl font-black">Watumiaji</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Orodha inaonyesha watumiaji 100 waliofungua akaunti hivi karibuni.</p></div>
          <label className="flex flex-col gap-2 text-sm font-semibold">Tafuta namba au username<input value={search} onChange={(event) => setSearch(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-72" /></label>
        </div>
        {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">{message}</p>}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="px-3 py-3 font-semibold">Akaunti</th><th scope="col" className="px-3 py-3 font-semibold">Salio</th><th scope="col" className="px-3 py-3 font-semibold">Imefunguliwa</th><th scope="col" className="px-3 py-3 font-semibold">Usimamizi</th></tr></thead>
            <tbody>
              {filteredUsers.map((user) => {
                const banned = user.bannedUntil && new Date(user.bannedUntil) > new Date()
                return <tr key={user.id} className="border-b border-border align-top">
                  <td className="px-3 py-4"><p className="font-bold">{user.phone || 'Namba haipo'}</p><p className="mt-1 text-muted-foreground">@{user.username || '—'} · {user.displayName}</p>{banned && <p className="mt-1 font-semibold">Akaunti imesimamishwa</p>}</td>
                  <td className="px-3 py-4 font-bold">{money(user.balance)}</td>
                  <td className="px-3 py-4 text-muted-foreground">{date(user.createdAt)}</td>
                  <td className="px-3 py-4"><button type="button" disabled={busyId === user.id} onClick={() => setBanned(user, !banned)} className="min-h-10 rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-60">{banned ? 'Rejesha akaunti' : 'Simamisha akaunti'}</button></td>
                </tr>
              })}
              {filteredUsers.length === 0 && <tr><td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">Hakuna akaunti inayolingana na utafutaji.</td></tr>}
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
