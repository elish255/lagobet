import type { Metadata } from 'next'
import { LimboGame } from '@/components/games/limbo-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Rocket Limbo | Lagobet',
  description: 'Weka lengo lako, rusha roketi na ushinde hadi 1000× ya dau lako.',
}

export default function Page() {
  return <InstantGamePage title="Rocket Limbo" render={(signedIn) => <LimboGame signedIn={signedIn} />} />
}
