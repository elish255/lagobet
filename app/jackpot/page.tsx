import type { Metadata } from 'next'
import Link from 'next/link'
import SportsJackpot from '@/components/sports-jackpot'

export const metadata: Metadata = {
  title: 'Jackpot | Lagobet',
  description: 'Sports Jackpot ya Lagobet: chagua 1, X au 2 kwa kila mechi ya raundi.',
}

export default function JackpotPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">Jackpot</h1>
        <Link href="/" className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-bold transition hover:border-primary">Rudi</Link>
      </header>
      <SportsJackpot />
    </main>
  )
}
