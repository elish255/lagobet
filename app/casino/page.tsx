import type { Metadata } from 'next'
import Link from 'next/link'
import CasinoGames from '@/components/casino/casino-games'
import JackpotBanner from '@/components/jackpot-banner'

export const metadata: Metadata = {
  title: 'Kasino | Lagobet',
  description: 'Michezo ya kasino ya Lagobet: Aviator, Mines, Dice na michezo mingine.',
}

export default function CasinoPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">Kasino</h1>
        <Link href="/" className="rounded-lg border border-border px-4 py-2 text-sm font-bold transition hover:bg-card">Rudi</Link>
      </header>
      <JackpotBanner />
      <CasinoGames />
    </main>
  )
}
