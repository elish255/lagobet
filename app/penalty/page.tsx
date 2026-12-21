import type { Metadata } from 'next'
import { PenaltyGame } from '@/components/games/penalty-game'
import { InstantGamePage } from '@/components/games/instant-game-page'

export const metadata: Metadata = {
  title: 'Penalty Kick | Lagobet',
  description: 'Piga penalti umpite kipa na ushinde hadi 1.94× ya dau lako.',
}

export default function Page() {
  return <InstantGamePage title="Penalty Kick" render={(signedIn) => <PenaltyGame signedIn={signedIn} />} />
}
