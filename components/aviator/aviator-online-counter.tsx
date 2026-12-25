import useSWR from 'swr'

const REFRESH_MS = 10000
const VIEWER_KEY = 'lagobet-aviator-viewer'

const numberFormat = new Intl.NumberFormat('en-US')

const ONLINE_AVATARS = [2, 5, 9] as const

type OnlinePlayers = { players: number }

function viewerId() {
  let id = window.sessionStorage.getItem(VIEWER_KEY)
  if (!id) {
    id = window.crypto.randomUUID()
    window.sessionStorage.setItem(VIEWER_KEY, id)
  }
  return id
}

async function fetchOnlinePlayers(url: string): Promise<OnlinePlayers> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ viewerId: viewerId() }),
  })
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
        {ONLINE_AVATARS.map((avatar) => (
          <img
            key={avatar}
            src={`/images/aviator-avatars/${avatar}.webp`}
            alt=""
            width={24}
            height={24}
            className="size-6 rounded-full border-2 border-card object-cover"
          />
        ))}
      </span>
      <span className="tabular-nums" aria-live="polite">
        {data ? numberFormat.format(data.players) : '…'}
      </span>
    </div>
  )
}
