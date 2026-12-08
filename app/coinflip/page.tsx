import type { Metadata } from 'next'
import { CoinFlipGame } from '@/components/games/coinflip-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Coin Flip | Lagobet',
  description: 'Chagua Heads au Tails na ushinde 1.94× kwa pesa halisi kutoka pochi yako ya Lagobet.',
}

export default function CoinFlipPage() {
  return <InstantGamePage title="Coin Flip" render={(signedIn) => <CoinFlipGame signedIn={signedIn} />} />
}
