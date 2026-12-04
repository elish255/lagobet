import Image from 'next/image'
import { multiplierAt, type AviatorPhase } from '@/lib/aviator'

const CURVE_POINTS = 48
const BETTING_WINDOW_MS = 6000
const TIME_WINDOW_MS = 15000
const HEIGHT_CEILING_MULTIPLIER = 20

function heightFraction(value: number) {
  return Math.min(1, Math.log(Math.max(value, 1)) / Math.log(HEIGHT_CEILING_MULTIPLIER))
}

type Props = {
  phase: AviatorPhase
  multiplier: number
  elapsedMs: number
  countdownMs: number
}

export function AviatorStage({ phase, multiplier, elapsedMs, countdownMs }: Props) {
  const points = Array.from({ length: CURVE_POINTS }, (_, index) => {
    const time = (elapsedMs * index) / (CURVE_POINTS - 1)
    const x = Math.min(92, (time / TIME_WINDOW_MS) * 92)
    const y = 92 - heightFraction(multiplierAt(time)) * 70
    return [x, y] as const
  })
  const [tipX, tipY] = points[points.length - 1]
  const line = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const area = `0,100 ${line} ${tipX.toFixed(2)},100`

  return (
    <div className="relative h-64 overflow-hidden rounded-xl border border-border bg-background sm:h-80">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <line key={`h${index}`} x1="0" x2="100" y1={index * 20} y2={index * 20} className="stroke-border" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
        ))}
        {Array.from({ length: 6 }, (_, index) => (
          <line key={`v${index}`} y1="0" y2="100" x1={index * 20} x2={index * 20} className="stroke-border" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
        ))}
        {phase === 'flying' ? (
          <>
            <polygon points={area} className="fill-crash/25" />
            <polyline points={line} fill="none" className="stroke-crash" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          </>
        ) : null}
      </svg>

      {phase === 'flying' ? (
        <Image
          src="/images/aviator-plane.png"
          alt=""
          aria-hidden="true"
          width={256}
          height={256}
          priority
          className="pointer-events-none absolute w-24 mix-blend-screen sm:w-32"
          style={{ left: `${tipX}%`, top: `${tipY}%`, transform: 'translate(-82%, -58%)' }}
        />
      ) : null}

      <div className="relative flex h-full flex-col items-center justify-center gap-3 px-4 text-center" aria-live="polite">
        {phase === 'betting' ? (
          <>
            <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Weka dau sasa</p>
            <p className="text-4xl font-bold tabular-nums text-foreground sm:text-5xl">{(countdownMs / 1000).toFixed(1)}s</p>
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-card" role="progressbar" aria-label="Muda wa kuweka dau" aria-valuemin={0} aria-valuemax={BETTING_WINDOW_MS} aria-valuenow={Math.round(countdownMs)}>
              <div className="h-full rounded-full bg-crash" style={{ width: `${Math.min(100, (countdownMs / BETTING_WINDOW_MS) * 100)}%` }} />
            </div>
          </>
        ) : phase === 'flying' ? (
          <p className="text-6xl font-bold tabular-nums text-foreground sm:text-8xl">{multiplier.toFixed(2)}x</p>
        ) : (
          <>
            <p className="text-sm font-semibold uppercase tracking-widest text-crash">Ndege imeondoka!</p>
            <p className="text-6xl font-bold tabular-nums text-crash sm:text-8xl">{multiplier.toFixed(2)}x</p>
          </>
        )}
      </div>
    </div>
  )
}
