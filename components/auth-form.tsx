'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { normalizeTanzaniaPhone } from '@/lib/phone'
import { createClient } from '@/lib/supabase/client'

type AuthMode = 'login' | 'signup'
type FormView = AuthMode | 'forgot' | 'verify'

export default function AuthForm({
  initialMode,
  allowSignup = true,
  nextPath = '/',
  heading,
}: {
  initialMode: AuthMode
  allowSignup?: boolean
  nextPath?: string
  heading?: string
}) {
  const safeNextPath = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/'
  const [view, setView] = useState<FormView>(initialMode)
  const [phone, setPhone] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [referralCode, setReferralCode] = useState('')
  const [adultConfirmed, setAdultConfirmed] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    const normalizedPhone = normalizeTanzaniaPhone(phone)
    const normalizedFullName = fullName.trim().replace(/\s+/g, ' ')
    if (view === 'signup' && (normalizedFullName.length > 100 || !/^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}'’.-]*)+$/u.test(normalizedFullName))) {
      setMessage('Weka majina yako kamili, ikiwemo jina la kwanza na la mwisho.')
      return
    }
    if (!normalizedPhone) {
      setMessage('Weka namba sahihi ya Tanzania, mfano 0712345678.')
      return
    }
    if (view === 'signup' && !adultConfirmed) {
      setMessage('Thibitisha kuwa una umri wa miaka 18 au zaidi ili kuendelea.')
      return
    }
    const minPasswordLength = 6
    if ((view === 'signup' || view === 'verify') && password.length < minPasswordLength) {
      setMessage(`Nenosiri lazima liwe na angalau herufi ${minPasswordLength}.`)
      return
    }
    if ((view === 'signup' || view === 'verify') && password !== confirmPassword) {
      setMessage('Nenosiri na uthibitisho wake havilingani.')
      return
    }

    setBusy(true)
    try {
      if (view === 'signup') {
        const response = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: normalizedPhone.local,
            fullName: normalizedFullName,
            password,
            adultConfirmed,
            referralCode,
          }),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Imeshindikana kufungua akaunti.')

        const supabase = createClient()
        const { error } = await supabase.auth.signInWithPassword({ phone: normalizedPhone.e164, password })
        if (error) {
          setView('login')
          setMessage('Akaunti imeundwa. Ingia kwa namba yako na nenosiri uliloweka.')
          return
        }
        router.replace(safeNextPath)
        router.refresh()
        return
      }

      if (view === 'login') {
        const supabase = createClient()
        const { error } = await supabase.auth.signInWithPassword({ phone: normalizedPhone.e164, password })
        if (error) throw new Error('Namba au nenosiri si sahihi.')
        router.replace(safeNextPath)
        router.refresh()
        return
      }

      if (view === 'forgot') {
        const response = await fetch('/api/auth/password-reset/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: normalizedPhone.local }),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Imeshindikana kuomba OTP.')
        setView('verify')
        setMessage(result.message ?? 'Ikiwa namba imesajiliwa, utapokea OTP kwa SMS.')
        return
      }

      const response = await fetch('/api/auth/password-reset/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalizedPhone.local, otp, password }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'OTP si sahihi au muda wake umeisha.')

      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({ phone: normalizedPhone.e164, password })
      if (error) {
        setView('login')
        setMessage('Nenosiri limesasishwa. Ingia kwa kutumia nenosiri jipya.')
        return
      }
      router.replace(safeNextPath)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Imeshindikana kukamilisha ombi. Jaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  const isSignup = view === 'signup'
  const isLogin = view === 'login'
  const isRecovery = view === 'forgot' || view === 'verify'
  const title = heading ?? (isLogin ? 'Karibu tena' : isSignup ? 'Fungua akaunti' : view === 'forgot' ? 'Umesahau nenosiri?' : 'Thibitisha OTP')

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8" aria-labelledby="auth-heading">
        <Link href="/" className="text-sm font-black tracking-wide">LAGO<span className="text-primary">BET</span></Link>
        <h1 id="auth-heading" className="mt-7 text-balance text-3xl font-black">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {isLogin ? 'Ingia kwa namba ya simu na nenosiri ili kufungua akaunti yako.'
            : isSignup ? 'Jisajili kwa namba ya Tanzania na nenosiri. Huduma hii ni kwa watu wenye miaka 18 na zaidi.'
              : view === 'forgot' ? 'Weka namba uliyosajili nayo. Ikiwa akaunti ipo, tutatuma OTP kwa SMS.'
                : 'Weka OTP ya SMS na nenosiri jipya. OTP inaisha baada ya dakika 10.'}
        </p>

        <form className="mt-7 flex flex-col gap-4" onSubmit={submit}>
          <div className="flex flex-col gap-2">
            <label htmlFor="phone" className="text-sm font-semibold">Namba ya simu</label>
            <input id="phone" type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0712345678" className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
          </div>

          {isSignup && <>
            <div className="flex flex-col gap-2">
              <label htmlFor="full-name" className="text-sm font-semibold">Majina kamili</label>
              <input id="full-name" type="text" autoComplete="name" minLength={5} maxLength={100} required value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Mfano: Amina Juma" className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
              <p className="text-xs text-muted-foreground">Jina hili litatumika kuthibitisha mpokeaji wa malipo ya SplashPay.</p>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="referral-code" className="text-sm font-semibold">Msimbo wa aliyekualika <span className="font-normal text-muted-foreground">(hiari)</span></label>
              <input id="referral-code" autoComplete="off" maxLength={32} value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm uppercase" />
            </div>
          </>}

          {(isLogin || isSignup || view === 'verify') && <div className="flex flex-col gap-2">
            <label htmlFor="password" className="text-sm font-semibold">{view === 'verify' ? 'Nenosiri jipya' : 'Nenosiri'}</label>
            <input id="password" type="password" autoComplete={isLogin ? 'current-password' : 'new-password'} minLength={isSignup || view === 'verify' ? 6 : undefined} maxLength={128} required aria-describedby={isSignup || view === 'verify' ? 'password-hint' : undefined} value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
{isSignup || view === 'verify' ? (
<p id="password-hint" className="text-xs text-muted-foreground">Andika nenosiri lenye herufi angalau 6 kwenye kisanduku hiki.</p>
) : null}
          </div>}

          {(isSignup || view === 'verify') && <div className="flex flex-col gap-2">
            <label htmlFor="confirm-password" className="text-sm font-semibold">Thibitisha nenosiri</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={6} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
          </div>}

          {view === 'verify' && <div className="flex flex-col gap-2">
            <label htmlFor="otp" className="text-sm font-semibold">OTP ya SMS</label>
            <input id="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-center font-mono text-lg tracking-[0.35em]" />
          </div>}

          {isSignup && <label className="flex items-start gap-3 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">
            <input type="checkbox" checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} className="mt-1 size-4 accent-primary" />
            <span>Nathibitisha kuwa nina umri wa miaka 18 au zaidi.</span>
          </label>}

          {message && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-background px-3 py-2 text-sm leading-relaxed">{message}</p>}
          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110 disabled:opacity-60">
            {busy ? 'Tafadhali subiri…' : isLogin ? 'Ingia' : isSignup ? 'Jisajili' : view === 'forgot' ? 'Tuma OTP kwa SMS' : 'Weka nenosiri jipya'}
          </button>
        </form>

        <div className="mt-6 flex flex-col gap-3 border-t border-border pt-5 text-center text-sm text-muted-foreground">
          {isLogin && <button type="button" onClick={() => { setView('forgot'); setMessage('') }} className="font-bold underline underline-offset-4">Umesahau nenosiri?</button>}
          {view === 'verify' && <button type="button" onClick={() => { setView('forgot'); setOtp(''); setMessage('') }} className="font-bold underline underline-offset-4">Omba OTP nyingine</button>}
          {allowSignup && (isLogin || isSignup) && <p>
            {isLogin ? 'Huna akaunti?' : 'Tayari una akaunti?'}{' '}
            <button type="button" onClick={() => { setView(isLogin ? 'signup' : 'login'); setMessage('') }} className="font-bold text-primary underline underline-offset-4">
              {isLogin ? 'Jisajili' : 'Ingia'}
            </button>
          </p>}
          {isRecovery && <button type="button" onClick={() => { setView('login'); setMessage('') }} className="font-bold underline underline-offset-4">Rudi kwenye kuingia</button>}
        </div>
        <p className="mt-5 text-center text-sm text-muted-foreground"><Link href="/" className="underline underline-offset-4">Rudi nyumbani</Link></p>
      </section>
    </main>
  )
}
