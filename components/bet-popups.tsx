'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import useSWR from 'swr'
import { CheckCircle2, Copy, Frown, Share2, Ticket, X } from 'lucide-react'
import { useTranslate } from '@/components/language-provider'

const money = (value: number) => `TZS ${value.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`

function Modal({ labelledBy, onClose, children }: { labelledBy: string; onClose: () => void; children: ReactNode }) {
  const t = useTranslate()
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={labelledBy} onClick={(event) => event.stopPropagation()} className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl motion-safe:animate-in motion-safe:zoom-in-95">
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t('Funga')} className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full bg-background/60 text-foreground transition hover:bg-background">
          <X size={18} />
        </button>
        {children}
      </div>
    </div>
  )
}

export type PlacedTicket = {
  betId: string
  stake: number
  totalOdds: number
  payout: number
  selections: Array<{ id: string; home: string; away: string; market: string; outcome: string; odds: number }>
}

export function BetPlacedDialog({ ticket, bookingCode, shareBusy, onShare, onClose }: {
  ticket: PlacedTicket
  bookingCode: string | null
  shareBusy: boolean
  onShare: () => void
  onClose: () => void
}) {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  const shareText = bookingCode ? `Mkeka wangu wa Lagobet: ${bookingCode}. Ingiza code hii kwenye bet slip kupata mechi zilezile.` : ''

  async function copyCode() {
    if (!bookingCode) return
    try {
      await navigator.clipboard.writeText(bookingCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Modal labelledBy="bet-placed-title" onClose={onClose}>
      <div className="flex flex-col items-center gap-2 bg-primary px-6 pb-6 pt-8 text-center text-primary-foreground">
        <span className="grid size-14 place-items-center rounded-full bg-primary-foreground text-primary motion-safe:animate-in motion-safe:zoom-in-50"><CheckCircle2 size={32} /></span>
        <h2 id="bet-placed-title" className="text-xl font-black uppercase tracking-wide">{t('Dau limepokelewa')}</h2>
        <p className="text-sm font-semibold text-primary-foreground/85">{t('Tiketi')} #{ticket.betId.slice(0, 8).toUpperCase()}</p>
      </div>
      <div className="flex flex-col gap-4 overflow-y-auto p-5">
        <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-background" aria-label={t('Mechi za tiketi')}>
          {ticket.selections.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{item.outcome}</p>
                <p className="truncate text-xs text-muted-foreground">{item.market} · {item.home} vs {item.away}</p>
              </div>
              <span className="shrink-0 text-sm font-black tabular-nums text-brand-text">{item.odds.toFixed(2)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-background p-2.5"><dt className="text-[11px] font-bold uppercase text-muted-foreground">{t('Dau')}</dt><dd className="mt-0.5 text-sm font-black tabular-nums">{money(ticket.stake)}</dd></div>
          <div className="rounded-lg bg-background p-2.5"><dt className="text-[11px] font-bold uppercase text-muted-foreground">Odds</dt><dd className="mt-0.5 text-sm font-black tabular-nums">{ticket.totalOdds.toFixed(2)}</dd></div>
          <div className="rounded-lg bg-background p-2.5"><dt className="text-[11px] font-bold uppercase text-muted-foreground">{t('Ushindi')}</dt><dd className="mt-0.5 text-sm font-black tabular-nums text-primary">{money(ticket.payout)}</dd></div>
        </dl>
        {bookingCode ? (
          <div className="flex flex-col gap-2 rounded-xl border border-dashed border-primary/60 bg-background p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Booking code</p>
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-2xl font-black tracking-widest text-primary">{bookingCode}</span>
              <button type="button" onClick={copyCode} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-bold transition hover:border-primary"><Copy size={14} /> {copied ? t('Imenakiliwa') : t('Nakili')}</button>
            </div>
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-secondary px-4 text-sm font-black text-secondary-foreground transition hover:brightness-110"><Share2 size={16} /> {t('Tuma WhatsApp')}</a>
          </div>
        ) : (
          <button type="button" onClick={onShare} disabled={shareBusy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-black transition hover:border-primary disabled:opacity-60"><Share2 size={16} /> {shareBusy ? t('Inatengenezwa…') : t('Shea mkeka / Book bet')}</button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link href="/account" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-bold transition hover:border-primary"><Ticket size={16} /> {t('Dau zangu')}</Link>
          <button type="button" onClick={onClose} className="min-h-12 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110">{t('Endelea kubeti')}</button>
        </div>
      </div>
    </Modal>
  )
}

type BetResult = { id: string; status: 'won' | 'lost'; stake: number; totalOdds: number; payout: number; selections: number }
const SEEN_KEY = 'lagobet:seen-bet-results'

const fetchResults = async (url: string): Promise<BetResult[]> => {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) return []
  const body = await response.json() as { results?: BetResult[] }
  return body.results ?? []
}

function readSeen(): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY)
    return raw ? new Set(JSON.parse(raw) as string[]) : null
  } catch {
    return new Set()
  }
}

function writeSeen(ids: Set<string>) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-50)))
  } catch {
    // Storage disabled: the popup may reappear on reload, which is harmless.
  }
}

export function BetResultWatcher({ enabled }: { enabled: boolean }) {
  const t = useTranslate()
  const { data } = useSWR(enabled ? '/api/bets/results' : null, fetchResults, { refreshInterval: 60_000, revalidateOnFocus: true })
  const [shown, setShown] = useState<BetResult | null>(null)

  useEffect(() => {
    if (!data || shown) return
    const seen = readSeen()
    if (!seen) {
      writeSeen(new Set(data.map((bet) => bet.id)))
      return
    }
    const next = data.find((bet) => !seen.has(bet.id))
    if (next) setShown(next)
  }, [data, shown])

  if (!shown) return null

  function dismiss() {
    const seen = readSeen() ?? new Set<string>()
    if (shown) seen.add(shown.id)
    writeSeen(seen)
    setShown(null)
  }

  const won = shown.status === 'won'
  return (
    <Modal labelledBy="bet-result-title" onClose={dismiss}>
      <div className={`relative flex flex-col items-center gap-3 px-6 pb-7 pt-10 text-center ${won ? 'bg-[#17191d] text-white' : 'bg-background text-foreground'}`}>
        <span className="pointer-events-none absolute inset-x-0 top-16 h-56 bg-[radial-gradient(ellipse_at_center,rgba(245,210,88,0.23),transparent_68%)]" aria-hidden="true" />
        <span className={`relative grid size-24 place-items-center rounded-full motion-safe:animate-in motion-safe:zoom-in-50 ${won ? 'bg-amber-300/10 shadow-[0_0_42px_rgba(245,210,88,0.35)]' : 'bg-crash/15 text-crash'}`}>
          {won ? <Image src="/images/golden-trophy.png" alt="Kombe la ushindi la dhahabu" width={112} height={140} className="h-32 w-28 object-contain drop-shadow-[0_8px_14px_rgba(245,190,45,0.45)]" priority /> : <Frown size={34} />}
        </span>
        <h2 id="bet-result-title" className="relative text-2xl font-black uppercase tracking-wide">{won ? t('Hongera! Umeshinda') : t('Mkeka umechanika')}</h2>
        {won ? (
          <p className="relative text-4xl font-black tabular-nums text-amber-300 motion-safe:animate-in motion-safe:fade-in">{money(shown.payout)}</p>
        ) : (
          <p className="max-w-64 text-sm leading-relaxed text-muted-foreground">{t('Usikate tamaa. Mechi moja au zaidi haikwenda kama ulivyotarajia.')}</p>
        )}
        <p className={`relative text-xs font-bold ${won ? 'text-white/75' : 'text-muted-foreground'}`}>{t('Tiketi')} #{shown.id.slice(0, 8).toUpperCase()}</p>
      </div>
      <div className="flex flex-col gap-4 p-5">
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-background p-2.5"><dt className="text-[11px] font-bold uppercase text-muted-foreground">{t('Dau')}</dt><dd className="mt-0.5 text-sm font-black tabular-nums">{money(shown.stake)}</dd></div>
          <div className="rounded-lg bg-background p-2.5"><dt className="text-[11px] font-bold uppercase text-muted-foreground">{t('Mechi')}</dt><dd className="mt-0.5 text-sm font-black tabular-nums">{shown.selections}</dd></div>
          <div className="rounded-lg bg-background p-2.5"><dt className="text-[11px] font-bold uppercase text-muted-foreground">Odds</dt><dd className="mt-0.5 text-sm font-black tabular-nums">{shown.totalOdds.toFixed(2)}</dd></div>
        </dl>
        {won && <p className="text-center text-sm text-muted-foreground">{t('Ushindi umeingizwa kwenye pochi yako.')}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Link href="/account" onClick={dismiss} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-bold transition hover:border-primary"><Ticket size={16} /> {t('Dau zangu')}</Link>
          <button type="button" onClick={dismiss} className={`min-h-12 rounded-lg px-4 text-sm font-black text-white transition hover:brightness-110 ${won ? 'bg-[#07963d]' : 'bg-primary'}`}>{won ? t('Beti tena') : t('Jaribu tena')}</button>
        </div>
      </div>
    </Modal>
  )
}

export function Toast({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex justify-center px-4 lg:bottom-8">
      {message && <p className="pointer-events-auto max-w-md rounded-xl border border-border bg-foreground px-4 py-3 text-center text-sm font-bold text-background shadow-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2">{message}</p>}
    </div>
  )
}
