'use client'

import Link from 'next/link'
import { Fragment, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminAuditRow, AdminUser } from '@/components/admin-dashboard'
import { MAX_ADMIN_WALLET_ADJUSTMENT_TZS } from '@/lib/wallet'

type Direction = 'credit' | 'debit'

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const date = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium' })
const loginDate = (value: string | null) => value ? new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'medium' }) + ' (TZ)' : 'Hakuna login iliyorekodiwa'
const maxAdjustment = MAX_ADMIN_WALLET_ADJUSTMENT_TZS
const BROADCAST_CONFIRMATION = 'TUMA KWA WOTE'

export default function AdminUsersPanel({ users, audit }: { users: AdminUser[]; audit: AdminAuditRow[] }) {
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [deleteReason, setDeleteReason] = useState('')
  const [busyId, setBusyId] = useState('')
  const [adjustingId, setAdjustingId] = useState('')
  const [adjustAmount, setAdjustAmount] = useState('')
  const [adjustReason, setAdjustReason] = useState('')
  const [message, setMessage] = useState('')
  const [smsDraft, setSmsDraft] = useState('')
  const [smsRecipientId, setSmsRecipientId] = useState('')
  const [sendingSms, setSendingSms] = useState(false)
  const [broadcastOpen, setBroadcastOpen] = useState(false)
  const [broadcastDraft, setBroadcastDraft] = useState('')
  const [broadcastConfirmation, setBroadcastConfirmation] = useState('')
  const [broadcasting, setBroadcasting] = useState(false)
  const router = useRouter()
  const smsRecipient = users.find((user) => user.id === smsRecipientId)
  const filteredUsers = users.filter((user) => `${user.phone} ${user.username} ${user.displayName}`.toLowerCase().includes(search.trim().toLowerCase()))
  const visibleIds = filteredUsers.map((user) => user.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))

  function toggleSelected(id: string) {
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id)
      if (current.length >= 50) {
        setMessage('Unaweza kuchagua akaunti zisizozidi 50 kwa kila ujumbe au hatua.')
        return current
      }
      return [...current, id]
    })
  }

  function toggleAllVisible() {
    setSelectedIds((current) => {
      if (allVisibleSelected) return current.filter((id) => !visibleIds.includes(id))
      const remaining = Math.max(0, 50 - current.length)
      const additions = visibleIds.filter((id) => !current.includes(id)).slice(0, remaining)
      if (additions.length < visibleIds.filter((id) => !current.includes(id)).length) setMessage('Uchaguzi umewekewa kikomo cha akaunti 50.')
      return [...current, ...additions]
    })
  }

  function openAdjustment(userId: string) {
    setAdjustingId(adjustingId === userId ? '' : userId)
    setAdjustAmount('')
    setAdjustReason('')
    setMessage('')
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

  async function sendMessageToSelected() {
    const text = smsDraft.trim()
    if (!smsRecipient || !smsRecipient.phone) {
      setMessage('Chagua akaunti moja yenye namba ya simu iliyosajiliwa.')
      return
    }
    if (text.length < 1 || text.length > 500) {
      setMessage('Ujumbe uwe na herufi 1 hadi 500.')
      return
    }
    const confirmed = window.confirm(`Tuma SMS kwa ${smsRecipient.phone}? SMS inaweza kuwa na gharama.`)
    if (!confirmed) return
    setSendingSms(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: [smsRecipient.id], message: text }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'SMS haikutumwa.')
      setMessage(`SMS imetumwa kwa ${smsRecipient.phone}.`)
      setSmsRecipientId('')
      setSmsDraft('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'SMS haikutumwa.')
    } finally {
      setSendingSms(false)
    }
  }

  async function sendMessageToAll() {
    const text = broadcastDraft.trim()
    if (text.length < 1 || text.length > 500) {
      setMessage('Ujumbe uwe na herufi 1 hadi 500.')
      return
    }
    if (broadcastConfirmation !== BROADCAST_CONFIRMATION) {
      setMessage(`Andika "${BROADCAST_CONFIRMATION}" kuthibitisha.`)
      return
    }
    const confirmed = window.confirm('Tuma SMS hii kwa watumiaji wote waliosajiliwa? Kila SMS inaweza kuwa na gharama na hatua hii haiwezi kurejeshwa.')
    if (!confirmed) return
    setBroadcasting(true)
    setMessage('Inatuma SMS kwa watumiaji wote… Usifunge ukurasa.')
    try {
      const response = await fetch('/api/admin/messages/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, confirmation: broadcastConfirmation }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'SMS hazikutumwa.')
      setMessage(`SMS zimetumwa kwa watumiaji ${Number(result.sent).toLocaleString('sw-TZ')}.`)
      setBroadcastDraft('')
      setBroadcastConfirmation('')
      setBroadcastOpen(false)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'SMS hazikutumwa.')
    } finally {
      setBroadcasting(false)
    }
  }

  async function deleteSelected() {
    const reason = deleteReason.trim()
    if (reason.length < 5) {
      setMessage('Eleza sababu ya kufuta akaunti (herufi 5 au zaidi).')
      return
    }
    const confirmed = window.confirm(`Unataka kufuta akaunti ${selectedIds.length}? Hatua hii haiwezi kurejeshwa.`)
    if (!confirmed) return
    setBusyId('bulk')
    setMessage('')
    try {
      const response = await fetch('/api/admin/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: selectedIds, reason }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (Array.isArray(result.failed)) setSelectedIds(result.failed)
        throw new Error(result.error ?? 'Akaunti hazikufutwa.')
      }
      setSelectedIds([])
      setDeleteReason('')
      setMessage(`Akaunti ${result.deleted.length} zimefutwa.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Akaunti hazikufutwa.')
    } finally {
      setBusyId('')
      router.refresh()
    }
  }

  async function adjustBalance(user: AdminUser, direction: Direction) {
    const amount = Number(adjustAmount)
    const reason = adjustReason.trim()
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > maxAdjustment) {
      setMessage(`Weka kiasi kati ya TZS 1 na TZS ${maxAdjustment.toLocaleString('sw-TZ')}.`)
      return
    }
    if (reason.length < 5) {
      setMessage('Eleza sababu ya kurekebisha salio (herufi 5 au zaidi).')
      return
    }
    const confirmed = window.confirm(`${direction === 'credit' ? 'Ongeza' : 'Punguza'} ${money(amount)} ${direction === 'credit' ? 'kwenye' : 'kutoka'} akaunti ${user.phone || user.username || user.id}?`)
    if (!confirmed) return
    setBusyId(user.id)
    setMessage('')
    try {
      const response = await fetch('/api/admin/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, amount, reason, direction, idempotencyKey: crypto.randomUUID() }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Salio halikurekebishwa.')
      setMessage(direction === 'credit' ? 'Salio limeongezwa.' : 'Salio limepunguzwa.')
      setAdjustingId('')
      setAdjustAmount('')
      setAdjustReason('')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Salio halikurekebishwa.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 className="text-xl font-black">Watumiaji</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Orodha inaonyesha akaunti zote. Tafuta kwa namba ya simu au username.</p></div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-2 text-sm font-semibold">Tafuta namba au username<input value={search} onChange={(event) => setSearch(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm sm:w-72" /></label>
            <button type="button" aria-expanded={broadcastOpen} aria-controls="admin-broadcast-sms" disabled={broadcasting} onClick={() => { setBroadcastOpen(!broadcastOpen); setMessage('') }} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{broadcastOpen ? 'Funga SMS kwa wote' : 'Tuma SMS kwa wote'}</button>
          </div>
        </div>

        {broadcastOpen && (
          <div id="admin-broadcast-sms" className="mt-5 flex flex-col gap-3 rounded-lg border border-primary/40 bg-background p-4">
            <div>
              <h3 className="text-base font-black">Tuma SMS kwa watumiaji wote</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">SMS itatumwa kwa namba walizojisajili nazo watumiaji wote. Akaunti za admin, zilizosimamishwa na zilizojiondoa kwenye SMS haziguswi.</p>
            </div>
            <label htmlFor="admin-broadcast-message" className="flex flex-col gap-2 text-sm font-semibold">
              <span className="flex items-center justify-between gap-2">Ujumbe<span className="font-normal text-muted-foreground">{broadcastDraft.length}/500</span></span>
              <textarea id="admin-broadcast-message" value={broadcastDraft} onChange={(event) => setBroadcastDraft(event.target.value)} maxLength={500} rows={4} disabled={broadcasting} className="min-h-28 resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm font-normal" placeholder="Andika ujumbe kwa watumiaji wote…" />
            </label>
            <label htmlFor="admin-broadcast-confirm" className="flex flex-col gap-2 text-sm font-semibold">
              {`Andika "${BROADCAST_CONFIRMATION}" kuthibitisha`}
              <input id="admin-broadcast-confirm" value={broadcastConfirmation} onChange={(event) => setBroadcastConfirmation(event.target.value)} disabled={broadcasting} autoComplete="off" className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-normal" />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-relaxed text-muted-foreground">Kikomo: mara 3 kwa saa 24. Kila SMS inatozwa na SpringTech.</p>
              <button type="button" disabled={broadcasting || busyId !== '' || !broadcastDraft.trim() || broadcastConfirmation !== BROADCAST_CONFIRMATION} onClick={sendMessageToAll} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{broadcasting ? 'Inatuma kwa wote…' : 'Tuma kwa wote'}</button>
            </div>
          </div>
        )}

        {selectedIds.length > 0 && (
          <div className="mt-5 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-background p-4">
            <label className="flex min-w-0 flex-1 flex-col gap-2 text-sm font-semibold">Sababu ya kufuta {selectedIds.length} zilizochaguliwa<input value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} maxLength={250} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm" /></label>
            <button type="button" disabled={busyId !== ''} onClick={deleteSelected} className="min-h-11 rounded-lg bg-destructive px-4 text-sm font-black text-destructive-foreground disabled:opacity-60">{busyId === 'bulk' ? 'Inafuta…' : 'Delete'}</button>
          </div>
        )}

        {smsRecipient && (
          <div className="mt-5 rounded-lg border border-border bg-background p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="text-base font-black">Tuma SMS kwa mtumiaji mmoja</h3><p className="mt-1 text-sm text-muted-foreground">Mpokeaji: {smsRecipient.displayName} · {smsRecipient.phone || 'Namba haipo'}</p></div>
              <button type="button" disabled={sendingSms} onClick={() => { setSmsRecipientId(''); setSmsDraft('') }} className="min-h-10 rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-60">Funga</button>
            </div>
            <label htmlFor="admin-user-sms" className="mt-3 flex flex-col gap-2 text-sm font-semibold">
              Ujumbe (herufi 1–500)
              <textarea id="admin-user-sms" value={smsDraft} onChange={(event) => setSmsDraft(event.target.value)} maxLength={500} rows={4} className="min-h-28 resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm font-normal" placeholder="Andika ujumbe wa kutuma kwa namba iliyosajiliwa…" />
            </label>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-relaxed text-muted-foreground">SMS itatumwa kwa akaunti hii pekee kupitia SpringTech. Thibitisha mpokeaji kabla ya kutuma.</p>
              <button type="button" disabled={sendingSms || busyId !== '' || !smsDraft.trim() || !smsRecipient.phone} onClick={sendMessageToSelected} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{sendingSms ? 'Inatuma SMS…' : 'Tuma SMS'}</button>
            </div>
          </div>
        )}

        {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">{message}</p>}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead><tr className="border-b border-border text-muted-foreground"><th scope="col" className="w-12 px-3 py-3"><input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} aria-label="Chagua akaunti zote zinazoonekana" className="size-4" /></th><th scope="col" className="px-3 py-3 font-semibold">Akaunti</th><th scope="col" className="px-3 py-3 font-semibold">Salio</th><th scope="col" className="px-3 py-3 font-semibold">Usajili / Login ya mwisho</th><th scope="col" className="px-3 py-3 font-semibold">Usimamizi</th></tr></thead>
            <tbody>
              {filteredUsers.map((user) => {
                const banned = user.bannedUntil && new Date(user.bannedUntil) > new Date()
                const label = user.phone || user.username || user.id
                const adjusting = adjustingId === user.id
                return <Fragment key={user.id}>
                  <tr className="border-b border-border align-top">
                    <td className="px-3 py-4"><input type="checkbox" checked={selectedIds.includes(user.id)} onChange={() => toggleSelected(user.id)} aria-label={`Chagua ${label}`} className="size-4" /></td>
                    <td className="px-3 py-4"><p className="font-bold">{user.phone || 'Namba haipo'}</p><p className="mt-1 text-muted-foreground">@{user.username || '—'} · {user.displayName}</p>{banned && <p className="mt-1 font-semibold">Akaunti imesimamishwa</p>}</td>
                    <td className="px-3 py-4 font-bold">{money(user.balance)}</td>
                    <td className="px-3 py-4 text-muted-foreground">{date(user.createdAt)}<p className="mt-2 text-xs">Login ya mwisho: {loginDate(user.lastSignInAt)}</p></td>
                    <td className="px-3 py-4"><div className="flex flex-wrap gap-2"><Link prefetch={false} href={`/elly/users/${encodeURIComponent(user.id)}`} className="inline-flex min-h-10 items-center rounded-lg border border-primary/30 px-3 text-sm font-bold text-primary">Angalia account (kusoma tu)</Link><button type="button" disabled={busyId !== ''} onClick={() => setBanned(user, !banned)} className="min-h-10 rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-60">{banned ? 'Rejesha akaunti' : 'Simamisha akaunti'}</button><button type="button" aria-expanded={smsRecipientId === user.id} disabled={busyId !== '' || sendingSms || !user.phone} onClick={() => { setSmsRecipientId(smsRecipientId === user.id ? '' : user.id); setSmsDraft(''); setMessage('') }} className="min-h-10 rounded-lg border border-primary/30 px-3 text-sm font-bold text-primary disabled:opacity-60">{smsRecipientId === user.id ? 'Funga SMS' : 'Tuma SMS'}</button><button type="button" aria-expanded={adjusting} disabled={busyId !== ''} onClick={() => openAdjustment(user.id)} className="min-h-10 rounded-lg border border-border px-3 text-sm font-bold disabled:opacity-60">Rekebisha salio</button></div></td>
                  </tr>
                  {adjusting && <tr className="border-b border-border bg-background">
                    <td colSpan={5} className="px-3 py-4">
                      <div className="flex flex-col gap-3 md:flex-row md:items-end">
                        <label className="flex flex-1 flex-col gap-2 text-sm font-semibold">Kiasi (TZS)<input type="number" inputMode="numeric" min="1" max={maxAdjustment} step="1" value={adjustAmount} onChange={(event) => setAdjustAmount(event.target.value)} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm" /></label>
                        <label className="flex flex-1 flex-col gap-2 text-sm font-semibold">Sababu<input maxLength={250} value={adjustReason} onChange={(event) => setAdjustReason(event.target.value)} className="min-h-11 rounded-lg border border-border bg-card px-3 text-sm" /></label>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={busyId !== ''} onClick={() => adjustBalance(user, 'credit')} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">Ongeza</button>
                          <button type="button" disabled={busyId !== ''} onClick={() => adjustBalance(user, 'debit')} className="min-h-11 rounded-lg border border-border px-4 text-sm font-black disabled:opacity-60">Punguza</button>
                          <button type="button" onClick={() => setAdjustingId('')} className="min-h-11 rounded-lg px-4 text-sm font-semibold text-muted-foreground">Funga</button>
                        </div>
                      </div>
                    </td>
                  </tr>}
                </Fragment>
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
