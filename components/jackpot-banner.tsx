import Image from 'next/image'
import SportsJackpot from '@/components/sports-jackpot'

export default function JackpotBanner() {
  return (
    <section aria-label="Jackpots" className="grid gap-3 sm:grid-cols-2">
      <SportsJackpot />
      <article className="overflow-hidden rounded-xl border border-border bg-card sm:col-span-2">
        <div className="relative h-32 sm:h-40">
          <Image src="/images/plinko-card.webp" alt="" fill sizes="100vw" className="object-cover" />
        </div>
        <div className="p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-brand-text">Casino Jackpot</p>
          <p className="mt-1 text-xl font-black tabular-nums sm:text-2xl">TZS 74,800,000,000</p>
          <p className="mt-1 text-sm text-muted-foreground">Mini · dropping soon</p>
        </div>
      </article>
    </section>
  )
}
