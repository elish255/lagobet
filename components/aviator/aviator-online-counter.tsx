import { useEffect, useState } from 'react'

const MIN_PLAYERS = 3200
const MAX_PLAYERS = 6400
const TICK_MS = 1800
const START_PLAYERS = 4700

const numberFormat = new Intl.NumberFormat('en-US')

const AVATAR_TONES = ['bg-primary', 'bg-crash', 'bg-muted-foreground'] as const

export function AviatorOnlineCounter() {
  const [players, setPlayers] = useState(START_PLAYERS)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPlayers((current) => {
        const drift = Math.round((Math.random() - 0.5) * 90)
        return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, current + drift))
      })
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2 rounded-full bg-card/85 py-1 pl-1 pr-3 text-sm font-semibold text-foreground">
      <span className="flex -space-x-2" aria-hidden="true">
        {AVATAR_TONES.map((tone) => (
          <span key={tone} className={`size-6 rounded-full border-2 border-card ${tone}`} />
        ))}
      </span>
      <span className="tabular-nums">{numberFormat.format(players)}</span>
    </div>
  )
}
