import type { Metadata } from 'next'
import { RpsGame } from '@/components/games/rps-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Rock Paper Scissors | Lagobet',
  description: 'Cheza Jiwe, Karatasi, Mkasi dhidi ya dealer na ushinde 1.91× ya dau lako.',
}

export default function Page() {
  return <InstantGamePage title="Rock Paper Scissors" render={(signedIn) => <RpsGame signedIn={signedIn} />} />
}
