import type { Metadata } from 'next'
import { ScratchGame } from '@/components/games/scratch-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Scratch & Win | Lagobet',
  description: 'Kwangua kadi, pata alama 3 zinazofanana na ushinde hadi 100× ya dau lako.',
}

export default function Page() {
  return <InstantGamePage title="Scratch & Win" render={(signedIn) => <ScratchGame signedIn={signedIn} />} />
}
