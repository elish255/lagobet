'use client'

import Link from 'next/link'
import { useState } from 'react'
import useSWR from 'swr'
import { Bomb, Gem } from 'lucide-react'
import { GAME_MAX_STAKE, GAME_MIN_STAKE, MINES_GRID_SIZE, MINES_MAX_COUNT, MINES_MIN_COUNT } from '@/lib/games/config'
import { formatMoney } from '@/lib/wallet'
import { isInsufficientBalanceMessage, showInsufficientBalance } from '@/lib/insufficient-balance'
import { postGameAction } from '@/components/games/post-game-action'
import { useGameBalance } from '@/components/games/use-game-balance'

type ActiveMinesGame = {
  id: string
  stake: number
  mines: number
  revealed: number[]
  multiplier: number
  next_multiplier: number | null
  status: 'active' | 'won' | 'lost'
  payout: number | null
  mine_tiles: number[] | null
}

type MinesResponse = { game: ActiveMinesGame | null }

const TILE_INDEXES = Array.from({ length: MINES_GRID_SIZE }, (_, index) => index)

async function fetchActiveGame(url: string): Promise<MinesResponse> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('game unavailable')
  return response.json()
}

export function MinesGame({ signedIn }: { signedIn: boolean }) {
  const { data, mutate } = useSWR<MinesResponse>(signedIn ? '/api/mines' : null, fetchActiveGame, {
    revalidateOnFocus: false,
  })
  const { balance, refreshBalance } = useGameBalance(signedIn)
  const [stake, setStake] = useState(1000)
  const [mineCount, setMineCount] = useState(3)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  const game = data?.game ?? null
  const isActive = game?.status === 'active'
  const stakeInvalid = !Number.isSafeInteger(stake) || stake < GAME_MIN_STAKE || stake > GAME_MAX_STAKE
  const mineInvalid = !Number.isSafeInteger(mineCount) || mineCount < MINES_MIN_COUNT || mineCount > MINES_MAX_COUNT

  async function runAction(payload: Record<string, unknown>) {
    if (pending) return
    setPending(true)
    setMessage('')
    try {
      const { game: nextGame } = await postGameAction<{ game: ActiveMinesGame }>('/api/mines', payload)
      await mutate({ game: nextGame }, { revalidate: false })
      void refreshBalance()
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Imeshindikana. Jaribu tena.'
      if (isInsufficientBalanceMessage(text)) showInsufficientBalance({ needed: stake, balance })
      else setMessage(text)
      void mutate()
      void refreshBalance()
    } finally {
      setPending(false)
    }
  }

  function startGame() {
    if (stakeInvalid || mineInvalid || pending) return
    if (stake > balance) {
      showInsufficientBalance({ needed: stake, balance })
      return
    }
    void runAction({ action: 'start', stake, mines: mineCount, idempotencyKey: crypto.randomUUID() })
  }

  function revealTile(tile: number) {
    if (!game || !isActive || pending || game.revealed.includes(tile)) return
    void runAction({ action: 'reveal', gameId: game.id, tile })
  }

  function cashOut() {
    if (!game || !isActive || pending) return
    void runAction({ action: 'cashout', gameId: game.id })
  }

  function startNewRound() {
    void mutate({ game: null }, { revalidate: false })
  }

  if (!signedIn) {
    return (
      <section className="grid gap-4 rounded-2xl border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">Ingia ili kucheza Mines kwa pesa halisi kutoka pochi yako.</p>
        <Link href="/auth?next=/mines" className="mx-auto rounded-lg bg-primary px-5 py-3 font-bold text-primary-foreground">
          Ingia
        </Link>
      </section>
    )
  }

  const finished = game !== null && !isActive

  return (
    <section aria-labelledby="mines-heading" className="grid gap-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="mines-heading" className="text-lg font-bold">Cheza Mines</h2>
        <p className="text-sm text-muted-foreground">
          Salio: <span className="font-bold text-foreground tabular-nums">{formatMoney(balance)}</span>
        </p>
      </div>

      {!game && (
        <div className="grid gap-4">
          <div className="grid gap-2">
            <label htmlFor="mines-stake" className="text-sm font-semibold">Dau (TZS)</label>
            <input
              id="mines-stake"
              type="number"
              inputMode="numeric"
              min={GAME_MIN_STAKE}
              max={GAME_MAX_STAKE}
              step={100}
              value={Number.isFinite(stake) ? stake : ''}
              onChange={(event) => setStake(Number(event.target.value))}
              aria-invalid={stakeInvalid}
              className="min-h-11 rounded-lg border border-border bg-background px-3 text-foreground tabular-nums aria-[invalid=true]:border-destructive"
            />
          </div>
          <div className="grid gap-2">
            <label htmlFor="mines-count" className="text-sm font-semibold">Idadi ya mabomu</label>
            <input
              id="mines-count"
              type="number"
              inputMode="numeric"
              min={MINES_MIN_COUNT}
              max={MINES_MAX_COUNT}
              value={Number.isFinite(mineCount) ? mineCount : ''}
              onChange={(event) => setMineCount(Number(event.target.value))}
              aria-invalid={mineInvalid}
              className="min-h-11 rounded-lg border border-border bg-background px-3 text-foreground tabular-nums aria-[invalid=true]:border-destructive"
            />
          </div>
          <button
            type="button"
            onClick={startGame}
            disabled={stakeInvalid || mineInvalid || pending}
            className="min-h-12 rounded-lg bg-primary px-4 font-black uppercase text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
          >
            {pending ? 'Inaanza...' : 'Anza mchezo'}
          </button>
        </div>
      )}

      {game && (
        <div className="grid gap-4">
          <dl className="grid grid-cols-3 gap-2 rounded-lg bg-background p-3 text-center text-sm">
            <div>
              <dt className="text-muted-foreground">Kizidishi</dt>
              <dd className="font-bold tabular-nums">{game.multiplier.toFixed(2)}x</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Inayofuata</dt>
              <dd className="font-bold tabular-nums">{game.next_multiplier ? `${game.next_multiplier.toFixed(2)}x` : '-'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Kutoa sasa</dt>
              <dd className="font-bold tabular-nums">{formatMoney(game.stake * game.multiplier)}</dd>
            </div>
          </dl>

          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Gridi ya Mines">
            {TILE_INDEXES.map((tile) => {
              const revealed = game.revealed.includes(tile)
              const isMine = game.mine_tiles?.includes(tile) ?? false

              if (revealed && isMine) {
                return (
                  <div key={tile} className="flex aspect-square items-center justify-center rounded-lg bg-destructive text-destructive-foreground">
                    <Bomb size={20} aria-hidden="true" />
                    <span className="sr-only">Bomu</span>
                  </div>
                )
              }
              if (revealed) {
                return (
                  <div key={tile} className="flex aspect-square items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Gem size={20} aria-hidden="true" />
                    <span className="sr-only">Almasi</span>
                  </div>
                )
              }
              if (finished && isMine) {
                return (
                  <div key={tile} className="flex aspect-square items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
                    <Bomb size={18} aria-hidden="true" />
                    <span className="sr-only">Bomu</span>
                  </div>
                )
              }
              return (
                <button
                  key={tile}
                  type="button"
                  onClick={() => revealTile(tile)}
                  disabled={!isActive || pending}
                  aria-label={`Kigae ${tile + 1}`}
                  className="aspect-square rounded-lg border border-mines-tile bg-mines-tile transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                />
              )
            })}
          </div>

          {isActive && (
            <button
              type="button"
              onClick={cashOut}
              disabled={pending || game.revealed.length < 1}
              className="min-h-12 rounded-lg bg-primary px-4 font-black uppercase text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
            >
              Toa pesa
            </button>
          )}

          {finished && (
            <div role="status" className="grid gap-3 rounded-lg border border-border bg-background p-4 text-center">
              <p className={`font-bold ${game.status === 'won' ? 'text-primary' : 'text-destructive'}`}>
                {game.status === 'won'
                  ? `Umeshinda TZS ${formatMoney(game.payout ?? 0).replace('TZS ', '')}`
                  : 'Umegonga bomu. Dau limepotea.'}
              </p>
              <button
                type="button"
                onClick={startNewRound}
                className="mx-auto min-h-11 rounded-lg border border-border px-4 font-bold hover:border-primary"
              >
                Cheza tena
              </button>
            </div>
          )}
        </div>
      )}

      {message && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {message}
        </p>
      )}
    </section>
  )
}
