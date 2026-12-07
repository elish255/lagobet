import type { Metadata } from 'next'
import Link from 'next/link'
import { MinesGame } from '@/components/games/mines-game'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Mines | Lagobet',
  description: 'Cheza Mines kwa pesa halisi kutoka pochi yako ya Lagobet. Fungua almasi, epuka mabomu.',
}

export default async function MinesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 px-3 py-4 sm:px-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight">Mines</h1>
        <Link href="/" className="rounded-lg border border-border px-4 py-2 text-sm font-bold hover:border-primary">
          Rudi
        </Link>
      </header>
      <MinesGame signedIn={Boolean(user)} />
    </main>
  )
}
