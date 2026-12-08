import Image from 'next/image'
import { Volume2 } from 'lucide-react'
import type { AviatorPhase } from '@/lib/aviator'
import { AviatorRays } from '@/components/aviator/aviator-rays'
import { AviatorOnlineCounter } from '@/components/aviator/aviator-online-counter'

const BETTING_WINDOW_MS = 6000
const CLIMB_MS = 7000
const START_X = 0
const END_X = 84
const GROUND_Y = 94
const CRUISE_Y = 30
const HOVER_RAMP_MS = 1200
const HOVER_Y_AMPLITUDE = 6
const HOVER_X_AMPLITUDE = 2.5

function planePosition(elapsedMs: number) {
  const progress = Math.min(1, Math.max(0, elapsedMs / CLIMB_MS))
  const eased = 1 - (1 - progress) ** 2.2
  let x = START_X + eased * (END_X - START_X)
  let y = GROUND_Y - eased * (GROUND_Y - CRUISE_Y)

  const hoverMs = elapsedMs - CLIMB_MS
  if (hoverMs > 0) {
    const strength = Math.min(1, hoverMs / HOVER_RAMP_MS)
    y += Math.sin(hoverMs / 650) * HOVER_Y_AMPLITUDE * strength
    x += Math.sin(hoverMs / 1100) * HOVER_X_AMPLITUDE * strength
  }
  return { x, y }
}

type Props = {
  phase: AviatorPhase
  multiplier: number
  elapsedMs: number
  countdownMs: number
  reconnecting?: boolean
  soundEnabled: boolean
  onToggleSound: () => void
}

export function AviatorStage({ phase, multiplier, elapsedMs, countdownMs, reconnecting = false, soundEnabled, onToggleSound }: Props) {
  const inAir = phase === 'flying' || phase === 'crashed'
  const crashed = phase === 'crashed'
  const { x: tipX, y: tipY } = planePosition(elapsedMs)
  const controlX = tipX * 0.6
  const curve = `M${START_X},${GROUND_Y} Q${controlX.toFixed(2)},${GROUND_Y} ${tipX.toFixed(2)},${tipY.toFixed(2)}`
  const area = `${curve} L${tipX.toFixed(2)},100 L${START_X},100 Z`

  return (
    <div className="relative h-64 overflow-hidden rounded-2xl bg-background sm:h-80">
      <AviatorRays />

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,var(--aviator-glow)_0%,transparent_65%)] transition-opacity duration-700 ${phase === 'flying' ? 'opacity-80' : 'opacity-0'}`}
      />

      {inAir ? (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${crashed ? 'opacity-0' : 'opacity-100'}`}
          aria-hidden="true"
        >
          <path d={area} className="fill-crash/30" />
          <path d={curve} fill="none" className="stroke-crash" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : null}

      {inAir ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute mix-blend-screen ${crashed ? 'aviator-fly-away' : ''}`}
          style={{ left: `${tipX}%`, top: `${tipY}%` }}
        >
          <Image
            src="/images/aviator-plane.webp"
            alt=""
            width={256}
            height={256}
            priority
            className="w-24 max-w-none -translate-x-[82%] -translate-y-[58%] sm:w-32"
          />
        </div>
      ) : null}

      <button
        type="button"
        onClick={onToggleSound}
        aria-pressed={soundEnabled}
        className={`absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5 text-xs font-semibold transition ${soundEnabled ? 'text-primary' : 'text-foreground'}`}
      >
        <Volume2 className="size-3.5" aria-hidden="true" />
        Tap for sound
      </button>

      <div className="relative flex h-full flex-col items-center justify-center gap-3 px-4 text-center" aria-live="polite">
        {phase === 'betting' ? (
          <>
            <p className="text-sm font-semibold uppercase tracking-widest text-foreground/80">Place your bets</p>
            <p className="text-4xl font-bold tabular-nums text-foreground sm:text-5xl">{(countdownMs / 1000).toFixed(1)}s</p>
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-card" role="progressbar" aria-label="Muda wa kuweka dau" aria-valuemin={0} aria-valuemax={BETTING_WINDOW_MS} aria-valuenow={Math.round(countdownMs)}>
              <div className="h-full rounded-full bg-crash" style={{ width: `${Math.min(100, (countdownMs / BETTING_WINDOW_MS) * 100)}%` }} />
            </div>
          </>
        ) : phase === 'flying' ? (
          <>
            <p className="text-6xl font-bold tabular-nums text-foreground sm:text-8xl">{multiplier.toFixed(2)}x</p>
            {reconnecting ? (
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Reconnecting…</p>
            ) : null}
          </>
        ) : (
          <>
            <p className="text-sm font-semibold uppercase tracking-widest text-foreground">Flew away!</p>
            <p className="text-6xl font-bold tabular-nums text-crash sm:text-8xl">{multiplier.toFixed(2)}x</p>
          </>
        )}
      </div>

      <AviatorOnlineCounter />
    </div>
  )
}
