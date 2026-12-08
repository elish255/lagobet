'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import useSWR from 'swr'
import { ChevronDown, Shuffle, Ticket, Trash2 } from 'lucide-react'
import { fetchJackpotFeed, JACKPOT_PICKS, type JackpotEntrySummary, type JackpotFeed, type JackpotPick } from '@/lib/jackpot'
import { isInsufficientBalanceMessage, showInsufficientBalance } from '@/lib/insufficient-balance'

const money = (amount: number) => `TZS ${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
const kickoff = (value: string) => new Date(value).toLocaleString('sw-TZ', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dar_es_Salaam' })
const PICK_LABEL: Record<JackpotPick, string> = { '1': 'Nyumbani', X: 'Sare', '2': 'Ugenini' }
const STATUS_LABEL: Record<JackpotEntrySummary['status'], string> = { pending: 'Inasubiri', won: 'Umeshinda', lost: 'Imepoteza', refunded: 'Imerejeshwa' }

export default function SportsJackpot() {
  const { data, mutate, isLoading } = useSWR<JackpotFeed>('/api/jackpots', fetchJackpotFeed, { refreshInterval: 60_000 })
  const [open, setOpen] = useState(false)
  const [picks, setPicks] = useState<Record<string, JackpotPick>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const requestKey = useRef<string | null>(null)

  const jackpot = data?.jackpot ?? null
  const matches = jackpot?.matches ?? []
  const pickedCount = matches.filter((match) => picks[match.id]).length
  const complete = matches.length > 0 && pickedCount === matches.length

  function choose(eventId: string, pick: JackpotPick) {
    requestKey.current = null
    setMessage('')
    setPicks((current) => (current[eventId] === pick ? Object.fromEntries(Object.entries(current).filter(([id]) => id !== eventId)) : { ...current, [eventId]: pick }))
  }

  function autoPick() {
    requestKey.current = null
    setPicks(Object.fromEntries(matches.map((match) => [match.id, JACKPOT_PICKS[Math.floor(Math.random() * 3)]])))
  }

  async function submit() {
    if (!jackpot || !complete || busy) return
    if (data?.balance !== null && data?.balance !== undefined && data.balance < jackpot.stake_tzs) {
      showInsufficientBalance({ needed: jackpot.stake_tzs, balance: data.balance })
      return
    }
    setBusy(true)
    setMessage('')
    requestKey.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/jackpots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jackpotId: jackpot.id, picks: matches.map((match) => ({ event_id: match.id, pick: picks[match.id] })), idempotencyKey: requestKey.current }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (isInsufficientBalanceMessage(result.error)) showInsufficientBalance({ needed: jackpot.stake_tzs, balance: data?.balance ?? null })
        else setMessage(result.error ?? 'Imeshindikana kuweka jackpot.')
        return
      }
      requestKey.current = null
      setPicks({})
      setMessage(`Tiketi ya jackpot imepokelewa. ${money(jackpot.stake_tzs)} imekatwa kwenye pochi yako.`)
      await mutate()
    } catch {
      setMessage('Mtandao haupatikani. Jaribu tena; ombi litatumia kitambulisho kilekile.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article id="jackpot" className="flex flex-col rounded-xl border border-border bg-card sm:col-span-2">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-brand-text">Sports Jackpot{jackpot ? ` · ${jackpot.title}` : ''}</p>
          {jackpot ? (
            <>
              <p className="mt-1 text-2xl font-black tabular-nums sm:text-3xl">{money(jackpot.prize_tzs)}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {matches.length} mechi · dau {money(jackpot.stake_tzs)} · inafungwa {kickoff(jackpot.closes_at)} · tiketi {jackpot.entries_count.toLocaleString('en-US')}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">{isLoading ? 'Inapakia jackpot…' : 'Hakuna jackpot iliyo wazi kwa sasa. Rudi baadaye kwa raundi mpya.'}</p>
          )}
        </div>
        {jackpot && (
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls="jackpot-picks" className="flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-black text-primary-foreground hover:brightness-110">
            <Ticket size={18} aria-hidden="true" /> {open ? 'Ficha mechi' : 'Cheza jackpot'}
            <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {jackpot && open && (
        <div id="jackpot-picks" className="flex flex-col gap-4 border-t border-border p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold">Chagua 1, X au 2 kwa kila mechi <span className="tabular-nums text-muted-foreground">({pickedCount}/{matches.length})</span></p>
            <div className="flex gap-2">
              <button type="button" onClick={autoPick} className="flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-bold hover:border-primary"><Shuffle size={16} aria-hidden="true" /> Chagua kwa bahati</button>
              <button type="button" onClick={() => { requestKey.current = null; setPicks({}) }} disabled={pickedCount === 0} className="flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-bold hover:border-primary disabled:opacity-50"><Trash2 size={16} aria-hidden="true" /> Futa</button>
            </div>
          </div>

          <ol className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {matches.map((match, index) => (
              <li key={match.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 w-6 shrink-0 text-right text-xs font-bold tabular-nums text-muted-foreground">{index + 1}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{match.home_team} <span className="font-normal text-muted-foreground">vs</span> {match.away_team}</p>
                    <p className="truncate text-xs text-muted-foreground">{match.competition} · {kickoff(match.starts_at)}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:w-52" role="group" aria-label={`${match.home_team} dhidi ya ${match.away_team}`}>
                  {JACKPOT_PICKS.map((pick) => {
                    const active = picks[match.id] === pick
                    return (
                      <button key={pick} type="button" aria-pressed={active} aria-label={`${pick} — ${PICK_LABEL[pick]}`} onClick={() => choose(match.id, pick)} className={`min-h-11 rounded-lg border text-sm font-black transition ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:border-primary'}`}>
                        {pick}
                      </button>
                    )
                  })}
                </div>
              </li>
            ))}
          </ol>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Ukipata mechi zote {matches.length} sahihi, unashinda {money(jackpot.prize_tzs)} (inagawanywa sawa kwa washindi wote).
              {data?.balance !== null && data?.balance !== undefined && <> Salio: <strong className="text-foreground">{money(data.balance)}</strong>.</>}
            </p>
            {data?.signedIn ? (
              <button type="button" onClick={submit} disabled={!complete || busy} className="min-h-12 shrink-0 rounded-lg bg-primary px-5 text-sm font-black text-primary-foreground hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? 'Inaweka…' : `Weka jackpot · ${money(jackpot.stake_tzs)}`}
              </button>
            ) : (
              <Link href="/auth?mode=login" className="flex min-h-12 shrink-0 items-center justify-center rounded-lg bg-primary px-5 text-sm font-black text-primary-foreground">Ingia ili kucheza</Link>
            )}
          </div>
          {message && <p role="status" className="rounded-lg bg-background p-3 text-sm">{message}</p>}

          {data && data.entries.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-black">Tiketi zako za jackpot</h3>
              <ul className="flex flex-col gap-2">
                {data.entries.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{entry.jackpot_title}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">{entry.picks.map((item) => item.pick).join(' ')}</p>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      {entry.correct_count !== null && <span className="tabular-nums text-muted-foreground">{entry.correct_count}/{entry.picks.length} sahihi</span>}
                      <span className={`rounded-full px-2.5 py-1 font-bold ${entry.status === 'won' ? 'bg-primary text-primary-foreground' : entry.status === 'lost' ? 'bg-crash/15 text-crash' : 'bg-card text-muted-foreground'}`}>
                        {STATUS_LABEL[entry.status]}{entry.status === 'won' ? ` · ${money(entry.payout_tzs)}` : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  )
}
