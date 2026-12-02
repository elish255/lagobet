import type { Metadata } from 'next'
import Link from 'next/link'
import AviatorGame from '@/components/aviator-game'

export const metadata: Metadata = {
  title: 'Aviator demo | Lagobet',
  description: 'Cheza Aviator kwa salio la demo. Hakuna pesa halisi inayotumika.',
}

export default function AviatorPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="font-semibold text-foreground">
          LAGO<span className="text-primary">BET</span>
        </Link>
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Rudi michezoni
        </Link>
      </header>
      <AviatorGame />
    </main>
  )
}
