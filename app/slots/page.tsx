import type { Metadata } from 'next'
import { SlotsGame } from '@/components/games/slots-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Lucky 777 | Lagobet',
  description: 'Zungusha Lucky 777 ya Lagobet na ushinde hadi 770× ya dau lako.',
}

export default function Page() {
  return <InstantGamePage title="Lucky 777" render={(signedIn) => <SlotsGame signedIn={signedIn} />} />
}
