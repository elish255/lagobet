'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type AuthMode = 'login' | 'signup'

export default function AuthForm({ initialMode }: { initialMode: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [adultConfirmed, setAdultConfirmed] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    if (mode === 'signup') {
      if (!adultConfirmed) {
        setMessage('Thibitisha kuwa una umri wa miaka 18 au zaidi ili kuendelea.')
        return
      }
      if (phone && !/^0[67]\d{8}$/.test(phone.replace(/\s/g, ''))) {
        setMessage('Weka namba sahihi ya simu ya Tanzania, mfano 0712345678.')
        return
      }
    }

    setBusy(true)
    const supabase = createClient()
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { display_name: name.trim(), phone: phone.replace(/\s/g, '') },
          },
        })
        if (error) throw error
        if (data.session) {
          router.replace('/account')
          router.refresh()
          return
        }
        setMessage('Angalia barua pepe yako ili kuthibitisha akaunti, kisha ingia.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
        router.replace('/account')
        router.refresh()
      }
    } catch {
      setMessage(mode === 'signup'
        ? 'Hatukuweza kuunda akaunti. Hakiki taarifa zako au jaribu tena baadaye.'
        : 'Barua pepe au nenosiri si sahihi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8" aria-labelledby="auth-heading">
        <Link href="/" className="text-sm font-black tracking-wide">LAGO<span className="text-primary">BET</span></Link>
        <h1 id="auth-heading" className="mt-7 text-balance text-3xl font-black">
          {mode === 'login' ? 'Karibu tena' : 'Fungua akaunti'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {mode === 'login' ? 'Ingia ili kuona pochi na historia ya akaunti yako.' : 'Tumia taarifa zako sahihi. Uthibitisho wa umri na utambulisho unahitajika kabla ya kuweka dau.'}
        </p>

        <form className="mt-7 space-y-4" onSubmit={submit}>
          {mode === 'signup' && <>
            <div className="space-y-2">
              <label htmlFor="full-name" className="text-sm font-semibold">Jina kamili</label>
              <input id="full-name" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
            </div>
            <div className="space-y-2">
              <label htmlFor="phone" className="text-sm font-semibold">Namba ya simu <span className="font-normal text-muted-foreground">(hiari)</span></label>
              <input id="phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0712345678" className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
            </div>
          </>}
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-semibold">Barua pepe</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
          </div>
          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-semibold">Nenosiri</label>
            <input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
          </div>
          {mode === 'signup' && <label className="flex items-start gap-3 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">
            <input type="checkbox" checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} className="mt-1 size-4 accent-primary" />
            <span>Nathibitisha kuwa nina umri wa miaka 18 au zaidi. Hii si mbadala wa uthibitisho rasmi wa umri.</span>
          </label>}
          {message && <p role="status" className="rounded-lg border border-border bg-background px-3 py-2 text-sm leading-relaxed">{message}</p>}
          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110 disabled:opacity-60">
            {busy ? 'Tafadhali subiri…' : mode === 'login' ? 'Ingia' : 'Jisajili'}
          </button>
        </form>

        <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
          {mode === 'login' ? 'Huna akaunti?' : 'Tayari una akaunti?'}{' '}
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage('') }} className="font-bold text-primary underline underline-offset-4">
            {mode === 'login' ? 'Jisajili' : 'Ingia'}
          </button>
        </div>
        <p className="mt-5 text-center text-sm text-muted-foreground"><Link href="/" className="underline underline-offset-4">Rudi nyumbani</Link></p>
      </section>
    </main>
  )
}
