import type { Metadata } from 'next'
import { KenoGame } from '@/components/games/keno-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Keno | Lagobet',
  description: 'Chagua namba hadi 10 kati ya 40 na ushinde hadi 4213× ya dau lako.',
}

export default function Page() {
  return <InstantGamePage title="Keno" render={(signedIn) => <KenoGame signedIn={signedIn} />} />
}
