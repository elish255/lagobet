'use client'

import Link from 'next/link'

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-bold">Sehemu hii haipatikani kwa sasa</h1>
      <p className="text-sm text-muted-foreground">Imeshindikana kupakia taarifa. Jaribu tena au rudi nyumbani.</p>
      <button type="button" onClick={reset} className="rounded-lg bg-primary px-5 py-3 font-bold text-primary-foreground">Jaribu tena</button>
      <Link href="/" className="text-sm font-semibold underline">Rudi nyumbani</Link>
    </main>
  )
}
