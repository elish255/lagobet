'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export function AdminBootstrapForm() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [secret, setSecret] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, bootstrapSecret: secret }),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Usanidi wa admin haukufanikiwa.')
        return
      }
      if (result.signedIn) {
        router.replace('/elly')
        router.refresh()
      } else {
        setPassword('')
        setSecret('')
        setMessage('Admin ameundwa. Ingia kwa namba na nenosiri lako.')
      }
    } catch {
      setMessage('Mtandao haupatikani. Hakiki hali ya admin kabla ya kujaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8" aria-labelledby="admin-setup-heading">
        <a href="/" className="text-sm font-black tracking-wide">LAGO<span className="text-primary">BET</span></a>
        <p className="mt-7 text-xs font-bold uppercase tracking-[0.16em] text-primary">Usanidi wa mara ya kwanza</p>
        <h1 id="admin-setup-heading" className="mt-2 text-balance text-3xl font-black">Fungua admin wa kwanza</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Tumia namba iliyohifadhiwa kwenye mipangilio ya server na bootstrap secret. Baada ya hatua hii, kuingia admin kutahitaji namba na nenosiri pekee.</p>
        <form className="mt-7 flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-2"><label htmlFor="admin-phone" className="text-sm font-semibold">Namba ya admin</label><input id="admin-phone" type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0712345678" className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
          <div className="flex flex-col gap-2"><label htmlFor="admin-password" className="text-sm font-semibold">Nenosiri la admin</label><input id="admin-password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
          <div className="flex flex-col gap-2"><label htmlFor="admin-bootstrap-secret" className="text-sm font-semibold">Bootstrap secret ya mara moja</label><input id="admin-bootstrap-secret" type="password" autoComplete="off" minLength={32} maxLength={256} required value={secret} onChange={(event) => setSecret(event.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
          {message && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-background px-3 py-2 text-sm leading-relaxed">{message}</p>}
          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{busy ? 'Tafadhali subiri…' : 'Unda admin wa kwanza'}</button>
        </form>
      </section>
    </main>
  )
}

export function AdminAccessDenied() {
  const router = useRouter()

  async function signOut() {
    await createClient().auth.signOut()
    router.replace('/elly')
    router.refresh()
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center sm:p-8">
        <h1 className="text-2xl font-black">Huna ruhusa ya admin</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Akaunti hii haijaongezwa kwenye orodha ya admin wa Lagobet.</p>
        <button type="button" onClick={signOut} className="mt-6 min-h-12 rounded-lg border border-border px-4 text-sm font-bold">Toka kwenye akaunti hii</button>
      </section>
    </main>
  )
}
