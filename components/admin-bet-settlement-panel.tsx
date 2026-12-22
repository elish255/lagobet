'use client'

import { useState } from 'react'
import useSWR from 'swr'

type AdminOpenBet = {
  id: string
  player: string
  stake: number
  totalOdds: number
  payout: number
  createdAt: string
  selections: AdminSelection[]
}

type SelectionResult = 'pending' | 'won' | 'lost'

type AdminSelection = {
  id: string
  match: string
  competition: string
  startsAt: string | null
  outcome: string
  result: SelectionResult | 'void'
  score: string | null
}

const resultButtons: { value: SelectionResult; label: string; active: string }[] = [
  { value: 'won', label: 'Imeshinda', active: 'border-primary bg-primary text-primary-foreground' },
  { value: 'lost', label: 'Imepoteza', active: 'border-crash bg-crash text-foreground' },
  { value: 'pending', label: 'Subiri', active: 'border-muted-foreground bg-card text-foreground' },
]

function SelectionResultRow({ selection, onSaved }: { selection: AdminSelection; onSaved: (message: string) => Promise<void> | void }) {
  const [score, setScore] = useState(selection.score ?? '')
  const [saving, setSaving] = useState(false)

  async function save(result: SelectionResult) {
    setSaving(true)
    try {
      const response = await fetch('/api/admin/bets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectionId: selection.id, result, score }),
      })
      const outcome = await response.json()
      if (!response.ok) throw new Error(outcome.error ?? 'Matokeo hayakuhifadhiwa.')
      await onSaved(`${selection.match}: matokeo yamehifadhiwa.`)
    } catch (saveError) {
      await onSaved(saveError instanceof Error ? saveError.message : 'Matokeo hayakuhifadhiwa.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="flex flex-col gap-2 px-3 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{selection.match}</span>
        <span className="text-muted-foreground">{selection.competition} · {selection.outcome}{selection.startsAt ? ` · ${date(selection.startsAt)}` : ''}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`score-${selection.id}`}>Matokeo ya goli kwa {selection.match}</label>
        <input
          id={`score-${selection.id}`}
          value={score}
          onChange={(event) => setScore(event.target.value)}
          placeholder="2-1"
          inputMode="numeric"
          maxLength={7}
          className="h-9 w-20 rounded-md border border-border bg-background px-2 text-center text-sm font-bold tabular-nums"
        />
        {resultButtons.map((button) => (
          <button
            key={button.value}
            type="button"
            disabled={saving}
            onClick={() => save(button.value)}
            aria-pressed={selection.result === button.value}
            className={`h-9 rounded-md border px-3 text-xs font-black disabled:opacity-60 ${selection.result === button.value ? button.active : 'border-border text-muted-foreground hover:text-foreground'}`}
          >
            {button.label}
          </button>
        ))}
      </div>
    </li>
  )
}

const money = (amount: number) => `TZS ${amount.toLocaleString('sw-TZ', { maximumFractionDigits: 0 })}`
const date = (value: string) => new Date(value).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' })

async function fetchOpenBets(url: string): Promise<AdminOpenBet[]> {
  const response = await fetch(url, { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Betslip hazikupakiwa.')
  return result.bets as AdminOpenBet[]
}

export default function AdminBetSettlementPanel() {
  const { data: bets, error, isLoading, mutate } = useSWR('/api/admin/bets', fetchOpenBets)
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')

  async function settle(bet: AdminOpenBet, result: 'won' | 'lost') {
    const label = result === 'won' ? 'Ameshinda' : 'Amepoteza'
    if (!window.confirm(`${label}? Dau ${money(bet.stake)} ya ${bet.player} itasuluhishwa sasa.${result === 'won' ? ` ${money(bet.payout)} itawekwa kwenye pochi.` : ''}`)) return
    setBusyId(bet.id)
    setMessage('')
    try {
      const response = await fetch('/api/admin/bets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betId: bet.id, result }),
      })
      const outcome = await response.json()
      if (!response.ok) throw new Error(outcome.error ?? 'Dau halikusuluhishwa.')
      setMessage(result === 'won' ? `Dau limesuluhishwa kuwa limeshinda. ${money(outcome.paid_tzs)} imelipwa kwenye pochi.` : 'Dau limesuluhishwa kuwa limepoteza.')
      await mutate()
    } catch (actionError) {
      setMessage(actionError instanceof Error ? actionError.message : 'Dau halikusuluhishwa.')
    } finally {
      setBusyId('')
    }
  }

  async function cancelBet(bet: AdminOpenBet) {
    if (!window.confirm(`Futa betslip ya ${bet.player}? ${money(bet.stake)} litarudishwa kwenye pochi yake. Hatua hii haiwezi kurudishwa.`)) return
    setBusyId(bet.id)
    setMessage('')
    try {
      const response = await fetch('/api/admin/bets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betId: bet.id, action: 'cancel' }),
      })
      const outcome = await response.json()
      if (!response.ok) throw new Error(outcome.error ?? 'Betslip haikufutwa.')
      setMessage(`Betslip ya ${bet.player} imefutwa. ${money(outcome.refunded_tzs)} limerudishwa kwenye pochi yake.`)
      await mutate()
    } catch (actionError) {
      setMessage(actionError instanceof Error ? actionError.message : 'Betslip haikufutwa.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-6" aria-labelledby="bet-settlement-heading">
      <div>
        <h2 id="bet-settlement-heading" className="text-xl font-black">Betslip za watumiaji</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Dau zilizo wazi zinaonekana hapa. Unaweza kusettle ushindi au hasara, au kufuta betslip na kurejesha stake yote kwenye pochi ya mchezaji. Weka matokeo ya kila mechi (goli na rangi) ili mtumiaji aone kijani au nyekundu.</p>
      </div>
      {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{message}</p>}

      {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Inapakia betslip…</p>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">{error.message}</p>}
      {bets && bets.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Hakuna dau zilizo wazi kwa sasa.</p>}

      {bets && bets.length > 0 && <div className="mt-5 flex flex-col gap-3">
        {bets.map((bet) => <article key={bet.id} className="rounded-lg border border-border bg-background p-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-lg font-black">{money(bet.stake)} <span className="text-sm font-semibold text-muted-foreground">· odds {bet.totalOdds.toFixed(2)}</span></p>
              <p className="mt-1 text-sm text-muted-foreground">{bet.player} · {date(bet.createdAt)}</p>
              <p className="mt-1 text-sm text-muted-foreground">Malipo yanayowezekana: {money(bet.payout)}</p>
            </div>
          </div>
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-card">
            {bet.selections.map((selection) => (
              <SelectionResultRow
                key={selection.id}
                selection={selection}
                onSaved={async (text) => {
                  setMessage(text)
                  await mutate()
                }}
              />
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <button type="button" disabled={busyId === bet.id} onClick={() => settle(bet, 'won')} className="min-h-11 flex-1 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{busyId === bet.id ? 'Inachakata…' : 'Ameshinda'}</button>
            <button type="button" disabled={busyId === bet.id} onClick={() => settle(bet, 'lost')} className="min-h-11 flex-1 rounded-lg border border-border px-4 text-sm font-bold disabled:opacity-60">Amepoteza</button>
            <button type="button" disabled={busyId === bet.id} onClick={() => cancelBet(bet)} className="min-h-11 flex-1 rounded-lg border border-border px-4 text-sm font-bold text-crash disabled:opacity-60">Futa na rudisha dau</button>
          </div>
        </article>)}
      </div>}
    </section>
  )
}
