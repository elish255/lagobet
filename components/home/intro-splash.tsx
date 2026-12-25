'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { INTRO_COOKIE, INTRO_QUIET_SECONDS } from '@/lib/intro'

type Phase = 'enter' | 'show' | 'exit' | 'done'

const SHOW_AFTER_MS = 500
const EXIT_AFTER_MS = 2700
const DONE_AFTER_MS = 3200

const revealEase = 'ease-[cubic-bezier(.34,1.56,.64,1)]'

export default function IntroSplash({ signedIn }: { signedIn: boolean }) {
  const [phase, setPhase] = useState<Phase>('enter')

  useEffect(() => {
    document.cookie = `${INTRO_COOKIE}=1; Path=/; Max-Age=${INTRO_QUIET_SECONDS}; SameSite=Lax`
    const timers = [
      window.setTimeout(() => setPhase('show'), SHOW_AFTER_MS),
      window.setTimeout(() => setPhase('exit'), EXIT_AFTER_MS),
      window.setTimeout(() => setPhase('done'), DONE_AFTER_MS),
    ]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [])

  if (phase === 'done') return null

  const revealed = phase !== 'enter'
  const leaving = phase === 'exit'
  const dismiss = () => setPhase('done')

  return (
    <div
      role="dialog"
      aria-label="Karibu Lagobet"
      className={`fixed inset-0 z-[100] overflow-hidden bg-scrim text-on-media transition-opacity duration-500 ${leaving ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      <Image src="/images/intro-welcome.webp" alt="" fill priority sizes="100vw" className="object-cover object-top" />
      <div className="absolute inset-0 bg-gradient-to-b from-scrim/45 via-scrim/10 to-scrim/90" aria-hidden="true" />

      <div className={`absolute inset-x-0 top-0 flex justify-center px-6 pt-14 transition duration-500 motion-reduce:transition-none ${revealEase} ${revealed ? 'translate-y-0 opacity-100' : '-translate-y-4 opacity-0'}`}>
        <span className="flex items-center gap-2">
          <Image src="/icons/icon-192.png" alt="" width={44} height={44} className="size-11 object-contain" />
          <span className="text-3xl font-black leading-none tracking-tight">LAGO<span className="text-primary">BET</span></span>
        </span>
      </div>

      <div className={`absolute inset-x-0 bottom-0 mx-auto flex max-w-xl flex-col px-7 pb-[72px] transition delay-100 duration-[600ms] motion-reduce:transition-none ${revealEase} ${revealed ? 'translate-y-0 opacity-100' : 'translate-y-7 opacity-0'}`}>
        {signedIn ? (
          <>
            <p className="text-sm font-medium text-on-media/70">Karibu tena,</p>
            <p className="mt-2 text-4xl font-black leading-tight tracking-tight text-balance">Tayari kwa <span className="text-primary">mechi za leo?</span></p>
            <p className="mt-2 text-sm leading-relaxed text-on-media/60">Odds zimesasishwa. Chagua mechi zako uweke dau.</p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-on-media/70">Karibu</p>
            <p className="mt-2 text-4xl font-black leading-tight tracking-tight">LAGO<span className="text-primary">BET</span></p>
            <p className="mt-2 text-sm leading-relaxed text-on-media/60">Michezo, odds halisi na malipo ya simu Tanzania.</p>
            <div className="mt-5 flex gap-2.5">
              <Link href="/auth?mode=signup" onClick={dismiss} className="flex h-12 flex-1 items-center justify-center rounded-xl bg-primary text-sm font-extrabold uppercase tracking-wide text-primary-foreground">Jisajili</Link>
              <Link href="/auth?mode=login" onClick={dismiss} className="flex h-12 flex-1 items-center justify-center rounded-xl border border-on-media/25 bg-on-media/10 text-sm font-bold uppercase tracking-wide backdrop-blur-sm">Ingia</Link>
            </div>
          </>
        )}
        <span className="mt-4 h-1 w-11 rounded-full bg-primary" aria-hidden="true" />
      </div>
    </div>
  )
}
