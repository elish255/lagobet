import type { Metadata } from 'next'
import { PlinkoGame } from '@/components/games/plinko-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Plinko | Lagobet',
  description: 'Dondosha mpira kwenye Plinko ya Lagobet na ushinde hadi 170× ya dau lako.',
}

export default function PlinkoPage() {
  return <InstantGamePage title="Plinko" render={(signedIn) => <PlinkoGame signedIn={signedIn} />} />
}
