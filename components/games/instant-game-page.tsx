import type { ReactNode } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'

export async function InstantGamePage({ title, render }: { title: string; render: (signedIn: boolean) => ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 px-3 py-4 sm:px-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight">{title}</h1>
        <Link href="/casino" className="rounded-lg border border-border px-4 py-2 text-sm font-bold hover:border-primary">Kasino</Link>
      </header>
      {render(Boolean(user))}
    </main>
  )
}
