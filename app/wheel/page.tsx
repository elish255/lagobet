import type { Metadata } from 'next'
import { WheelGame } from '@/components/games/wheel-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Lucky Wheel | Lagobet',
  description: 'Zungusha Lucky Wheel ya Lagobet na ushinde hadi 5.7× ya dau lako.',
}

export default function WheelPage() {
  return <InstantGamePage title="Lucky Wheel" render={(signedIn) => <WheelGame signedIn={signedIn} />} />
}
