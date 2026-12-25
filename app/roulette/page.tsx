import type { Metadata } from 'next'
import { RouletteGame } from '@/components/games/roulette-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Roulette | Lagobet',
  description: 'Roulette ya Ulaya: bashiri namba au rangi na ushinde hadi 36× ya dau lako.',
}

export default function Page() {
  return <InstantGamePage title="Roulette" render={(signedIn) => <RouletteGame signedIn={signedIn} />} />
}
