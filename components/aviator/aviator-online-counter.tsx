import useSWR from 'swr'

const REFRESH_MS = 15000

const numberFormat = new Intl.NumberFormat('en-US')

const AVATAR_TONES = ['bg-primary', 'bg-crash', 'bg-muted-foreground'] as const

type OnlinePlayers = { players: number }

async function fetchOnlinePlayers(url: string): Promise<OnlinePlayers> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Imeshindikana kupata idadi ya wachezaji.')
  return response.json()
}

export function AviatorOnlineCounter() {
  const { data } = useSWR('/api/aviator/online', fetchOnlinePlayers, {
    refreshInterval: REFRESH_MS,
    revalidateOnFocus: false,
  })

  return (
    <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2 rounded-full bg-card/85 py-1 pl-1 pr-3 text-sm font-semibold text-foreground">
      <span className="flex -space-x-2" aria-hidden="true">
        {AVATAR_TONES.map((tone) => (
          <span key={tone} className={`size-6 rounded-full border-2 border-card ${tone}`} />
        ))}
      </span>
      <span className="tabular-nums" aria-live="polite">
        {data ? numberFormat.format(data.players) : '…'}
      </span>
    </div>
  )
}
