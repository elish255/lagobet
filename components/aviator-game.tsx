'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import useSWR from 'swr'
import { Maximize2, ShieldCheck, Volume2, VolumeX, Wallet, X } from 'lucide-react'
import { fetchPublicSettings, type PublicSettings } from '@/lib/settings'
import { useAviatorSound } from '@/components/aviator/use-aviator-sound'
import { elapsedForMultiplier, formatTzs, multiplierAt, type AviatorPhase, type AviatorState } from '@/lib/aviator'
import { AviatorStage } from '@/components/aviator/aviator-stage'
import { AviatorBetPanel } from '@/components/aviator/aviator-bet-panel'
import { AviatorBetsList, multiplierStyle } from '@/components/aviator/aviator-bets-list'
import { AviatorWinToast, type AviatorWinNotice } from '@/components/aviator/aviator-win-toast'
import { AVIATOR_LOADER_MS, AviatorLoader } from '@/components/aviator/aviator-loader'

const STALE_SYNC_MS = 2500
const STATE_RETRY_MAX_MS = 4000

const AVIATOR_THEME = {
  '--background': '#0c0c0d',
  '--foreground': '#ffffff',
  '--card': '#1b1c1d',
  '--primary': '#22d34a',
  '--primary-foreground': '#04120a',
  '--crash': '#e5173f',
  '--muted-foreground': '#9a9ca2',
  '--border': '#2a2b2d',
  '--aviator-glow': 'rgb(24 74 110 / 0.6)',
  '--aviator-low': '#3ea6ff',
  '--aviator-mid': '#a35cff',
  '--aviator-high': '#ff3fa4',
} as CSSProperties

// Must keep a stable identity: SWR restarts its polling timer whenever refreshInterval changes,
// and this component re-renders every animation frame, so an inline function never lets the timer fire.
function stateRefreshInterval(latest?: AviatorState) {
  return latest?.round.phase === 'crashed' ? 900 : 300
}

async function fetchState(url: string): Promise<AviatorState> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('state unavailable')
  return response.json()
}

function useFrameClock(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    let frame = 0
    const tick = () => {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active])
  return now
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => undefined)
    return
  }
  void document.documentElement.requestFullscreen().catch(() => undefined)
}

export default function AviatorGame({ signedIn }: { signedIn: boolean }) {
  const offsetRef = useRef(0)
  const lastSyncRef = useRef(0)
  const { data, error, mutate } = useSWR<AviatorState>('/api/aviator/state', fetchState, {
    refreshInterval: stateRefreshInterval,
    dedupingInterval: 0,
    revalidateOnFocus: true,
    // SWR pauses refreshInterval while an error is cached and backs off for minutes by default,
    // which left the client extrapolating a finished round forever.
    onErrorRetry: (_error, _key, _config, revalidate, { retryCount }) => {
      window.setTimeout(() => revalidate({ retryCount }), Math.min(1000 * 2 ** Math.min(retryCount, 2), STATE_RETRY_MAX_MS))
    },
    onSuccess: (state) => {
      offsetRef.current = state.server_time - Date.now()
      lastSyncRef.current = state.server_time
    },
  })

  const [loaderDone, setLoaderDone] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setLoaderDone(true), AVIATOR_LOADER_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const round = data?.round ?? null
  const now = useFrameClock(Boolean(round && round.phase !== 'crashed'))
  const serverNow = now + offsetRef.current

  let phase: AviatorPhase = round?.phase ?? 'betting'
  if (round && phase !== 'crashed') phase = serverNow < round.starts_at ? 'betting' : 'flying'
  const reconnecting = phase === 'flying' && serverNow - lastSyncRef.current > STALE_SYNC_MS
  const elapsedMs = !round
    ? 0
    : phase === 'flying'
      ? Math.min(serverNow, lastSyncRef.current + STALE_SYNC_MS) - round.starts_at
      : phase === 'crashed' && round.crash_point
        ? elapsedForMultiplier(round.crash_point)
        : 0
  const multiplier = phase === 'flying' ? multiplierAt(elapsedMs) : phase === 'crashed' ? round?.crash_point ?? 1 : 1
  const countdownMs = round ? Math.max(0, round.starts_at - serverNow) : 0

  const { data: settings } = useSWR<PublicSettings>('/api/settings', fetchPublicSettings, { refreshInterval: 30_000 })
  const sound = useAviatorSound({
    phase,
    multiplier,
    flyUrl: settings?.aviator_sounds.fly_url ?? null,
    crashUrl: settings?.aviator_sounds.crash_url ?? null,
  })

  const balance = Number(data?.balance ?? 0)
  const myBets = data?.my_bets ?? []
  const lastCrashed = data?.history[0]

  const [winNotice, setWinNotice] = useState<(AviatorWinNotice & { id: number }) | null>(null)
  const dismissWinNotice = useCallback(() => setWinNotice(null), [])
  const previousBetStatuses = useRef(new Map<string, string>())
  const { playCashout } = sound
  useEffect(() => {
    const previous = previousBetStatuses.current
    previousBetStatuses.current = new Map(myBets.map((bet) => [bet.id, bet.status]))
    const cashedOut = myBets.filter((bet) => bet.status === 'won' && previous.get(bet.id) === 'active')
    const latest = cashedOut[cashedOut.length - 1]
    if (!latest) return
    playCashout()
    setWinNotice({ id: Date.now(), multiplier: Number(latest.multiplier ?? 1), payout: Number(latest.payout ?? 0) })
  }, [myBets, playCashout])

  const router = useRouter()
  const hasOpenBet = myBets.some((bet) => bet.status === 'active')

  const exitAviator = () => {
    if (hasOpenBet && !window.confirm('Una dau bado liko live kwenye raundi hii. Ukitoka sasa dau lako litaendelea bila wewe. Una uhakika unataka kutoka?')) return
    router.push('/')
  }

  const refresh = () => {
    void mutate()
  }

  const statusLabel = phase === 'betting' ? 'Next flight in' : phase === 'flying' ? 'Flying' : 'Flew away'
  const statusValue = phase === 'betting' ? `${(countdownMs / 1000).toFixed(1)}s` : `${multiplier.toFixed(2)}x`

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 rounded-2xl bg-background p-3 text-foreground sm:p-4" style={AVIATOR_THEME}>
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={exitAviator} aria-label="Exit Aviator" className="flex items-center gap-2 rounded-full bg-card px-3 py-2 text-sm font-semibold text-foreground">
            <X className="size-4" aria-hidden="true" />
            EXIT
          </button>
          <h1 className="text-2xl font-black italic tracking-tight text-crash">Aviator</h1>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={toggleFullscreen} aria-label="Full screen" title="Full screen" className="flex size-9 items-center justify-center rounded-full bg-card text-foreground">
            <Maximize2 className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={sound.toggle}
            aria-pressed={sound.enabled}
            aria-label={sound.enabled ? 'Zima sauti' : 'Washa sauti'}
            title={sound.enabled ? 'Zima sauti' : 'Washa sauti'}
            className={`flex size-9 items-center justify-center rounded-full bg-card transition ${sound.enabled ? 'text-primary' : 'text-muted-foreground'}`}
          >
            {sound.enabled ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
          </button>
          {signedIn ? (
            <div className="flex items-center gap-2 rounded-full bg-card py-1 pl-3 pr-1 text-sm">
              <Wallet className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only">Salio</span>
              <span className="font-bold tabular-nums text-primary">TZS {formatTzs(balance)}</span>
              <Link href="/account#deposit" className="flex min-h-9 items-center rounded-full bg-primary px-3 text-xs font-black uppercase text-primary-foreground">Weka</Link>
            </div>
          ) : (
            <Link href="/auth?next=/aviator" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Login</Link>
          )}
        </div>
      </header>

      {winNotice ? <AviatorWinToast key={winNotice.id} notice={winNotice} onDismiss={dismissWinNotice} /> : null}

      <ol aria-label="Raundi zilizopita" className="flex gap-2 overflow-x-auto pb-1">
        {(data?.history ?? []).map((item) => (
          <li key={item.id} className="shrink-0 rounded-full bg-card px-2.5 py-1 text-xs font-bold tabular-nums" style={multiplierStyle(item.crash_point)}>
            {Number(item.crash_point).toFixed(2)}x
          </li>
        ))}
      </ol>

      {error && !data ? (
        <div className="flex h-64 items-center justify-center rounded-2xl bg-card p-6 text-center text-muted-foreground sm:h-80">
          Imeshindikana kuunganisha na mchezo. Inajaribu tena...
        </div>
      ) : (
        <div className="relative">
          <AviatorStage
            phase={phase}
            multiplier={multiplier}
            elapsedMs={elapsedMs}
            countdownMs={countdownMs}
            reconnecting={reconnecting}
            soundEnabled={sound.enabled}
            onToggleSound={sound.toggle}
          />
          <AviatorLoader done={loaderDone} />
        </div>
      )}

      <div className="flex items-center justify-between rounded-xl bg-card px-4 py-3 text-sm font-semibold uppercase tracking-wide">
        <span className="text-muted-foreground">{statusLabel}</span>
        <span className="tabular-nums text-crash">{statusValue}</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {([1, 2] as const).map((slot) => (
          <AviatorBetPanel
            key={slot}
            slot={slot}
            roundId={round?.id ?? null}
            phase={phase}
            multiplier={multiplier}
            bet={myBets.find((bet) => bet.slot === slot)}
            signedIn={signedIn}
            balance={balance}
            onChanged={refresh}
          />
        ))}
      </div>

      <AviatorBetsList bets={data?.bets ?? []} betsCount={data?.bets_count ?? 0} myHistory={data?.my_history ?? []} signedIn={signedIn} roundId={round?.id ?? 0} phase={phase} multiplier={multiplier} crashPoint={round?.crash_point ?? null} />

      <details className="rounded-xl bg-card p-4 text-sm text-muted-foreground">
        <summary className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Haki ya mchezo (provably fair)
        </summary>
        <div className="mt-3 flex flex-col gap-2 leading-relaxed">
          <p>Kila raundi ina seed ya siri. Hash yake (SHA-256) inaonyeshwa kabla ndege haijaruka, na seed yenyewe hufunuliwa baada ya ndege kuondoka. Hivyo matokeo hayawezi kubadilishwa katikati ya raundi.</p>
          <p className="break-all"><span className="text-foreground">Hash ya raundi #{round?.id ?? '-'}:</span> <span className="font-mono text-xs">{round?.seed_hash ?? '-'}</span></p>
          {round?.server_seed ? (
            <p className="break-all"><span className="text-foreground">Seed iliyofunuliwa:</span> <span className="font-mono text-xs">{round.server_seed}</span></p>
          ) : null}
          <p>Kizidisho = floor(97 / (1 − r)) / 100, ambapo r ni biti 52 za kwanza za SHA-256(&quot;crash:&quot; + seed) zikigawanywa kwa 2^52. RTP ni 97%.</p>
          {lastCrashed ? <p>Raundi iliyopita: <span style={multiplierStyle(lastCrashed.crash_point)}>{Number(lastCrashed.crash_point).toFixed(2)}x</span></p> : null}
        </div>
      </details>

      <p className="text-center text-xs text-muted-foreground">Huduma hii ni ya watu wenye miaka 18 na zaidi. Cheza kwa uwajibikaji.</p>
    </div>
  )
}
