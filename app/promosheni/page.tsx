import type { Metadata } from 'next'
import Link from 'next/link'
import { Gift, ShieldCheck } from 'lucide-react'
import { PROMOTION_TERMS, PROMOTIONS } from '@/lib/promotions'

export const metadata: Metadata = {
  title: 'Promosheni | Lagobet',
  description: 'Bonasi na promosheni za sasa kwenye Lagobet.',
}

export default function PromotionsPage() {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 pb-16 pt-6 md:px-8">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="text-xl font-black tracking-tight">LAGO<span className="text-primary">BET</span></Link>
        <Link href="/" className="rounded-lg border border-border px-4 py-2.5 text-sm font-bold hover:border-primary">Rudi michezoni</Link>
      </header>

      <section className="mt-10" aria-labelledby="promotions-heading">
        <p className="inline-flex items-center gap-2 text-sm font-bold text-primary"><Gift size={16} aria-hidden="true" /> Promosheni</p>
        <h1 id="promotions-heading" className="mt-3 text-balance text-3xl font-black sm:text-4xl">Pata bonasi unapoanza kucheza</h1>
        <p className="mt-3 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground">Bonasi zote hapa zinaingia kwenye pochi yako ya Lagobet. Fuata hatua zilizoorodheshwa kwa kila promosheni.</p>
      </section>

      <ul className="mt-8 grid gap-4 md:grid-cols-3">
        {PROMOTIONS.map((promotion) => (
          <li key={promotion.id} className="flex flex-col rounded-xl border border-border bg-card p-5">
            <p className="text-sm font-bold text-muted-foreground">{promotion.title}</p>
            <p className="mt-2 text-2xl font-black text-primary">{promotion.reward}</p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{promotion.summary}</p>
            <ol className="mt-5 flex flex-col gap-3 border-t border-border pt-5 text-sm leading-relaxed">
              {promotion.steps.map((step) => (
                <li key={step} className="flex gap-3">
                  <span className="mt-0.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>

      <section className="mt-10 rounded-xl border border-border bg-card p-5 sm:p-6" aria-labelledby="promotion-terms-heading">
        <h2 id="promotion-terms-heading" className="text-lg font-black">Masharti</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
          {PROMOTION_TERMS.map((term) => <li key={term}>{term}</li>)}
        </ul>
        <p className="mt-5 flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} className="text-primary" aria-hidden="true" /> Cheza kwa uwajibikaji</p>
      </section>
    </main>
  )
}
