'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDownToLine, Wallet, X } from 'lucide-react'
import { INSUFFICIENT_BALANCE_EVENT, type InsufficientBalanceDetail } from '@/lib/insufficient-balance'

const money = (amount: number) => `TZS ${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`

export default function InsufficientBalanceAlert() {
  const [detail, setDetail] = useState<InsufficientBalanceDetail | null>(null)
  const [showCount, setShowCount] = useState(0)
  const depositRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    function onShow(event: Event) {
      setDetail((event as CustomEvent<InsufficientBalanceDetail>).detail ?? {})
      setShowCount((count) => count + 1)
    }
    window.addEventListener(INSUFFICIENT_BALANCE_EVENT, onShow)
    return () => window.removeEventListener(INSUFFICIENT_BALANCE_EVENT, onShow)
  }, [])

  useEffect(() => {
    if (!detail) return
    depositRef.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setDetail(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detail, showCount])

  if (!detail) return null

  const shortfall = detail.needed !== undefined && typeof detail.balance === 'number' ? Math.max(detail.needed - detail.balance, 0) : null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-center px-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <div
        key={showCount}
        role="alertdialog"
        aria-labelledby="insufficient-balance-title"
        aria-describedby="insufficient-balance-body"
        className="pointer-events-auto flex w-full max-w-md flex-col gap-4 rounded-xl border border-crash/50 bg-card p-4 text-card-foreground shadow-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-4"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-crash/15 text-crash">
            <Wallet size={20} aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id="insufficient-balance-title" className="text-base font-black">Salio halitoshi</h2>
            <p id="insufficient-balance-body" className="text-sm leading-relaxed text-muted-foreground">
              {shortfall !== null && shortfall > 0
                ? <>Dau ni <strong className="text-foreground">{money(detail.needed!)}</strong> lakini salio lako ni <strong className="text-foreground">{money(detail.balance!)}</strong>. Ongeza angalau {money(shortfall)} ili uendelee.</>
                : 'Huna salio la kutosha kwa dau hili. Weka pesa kwenye pochi yako ili uendelee kucheza.'}
            </p>
          </div>
          <button type="button" onClick={() => setDetail(null)} aria-label="Funga" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex gap-2">
          <Link ref={depositRef} href="/account#deposit" onClick={() => setDetail(null)} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground hover:brightness-110">
            <ArrowDownToLine size={18} aria-hidden="true" /> Weka pesa (Deposit)
          </Link>
          <button type="button" onClick={() => setDetail(null)} className="min-h-11 rounded-lg border border-border px-4 text-sm font-bold text-muted-foreground hover:text-foreground">
            Baadaye
          </button>
        </div>
      </div>
    </div>
  )
}
