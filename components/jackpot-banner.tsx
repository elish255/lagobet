const jackpots = [
  { label: 'Sports Jackpot', amount: 'TZS 136,000,000,000', detail: '13 games · closes 18:00' },
  { label: 'Casino Jackpot', amount: 'TZS 74,800,000,000', detail: 'Mini · dropping soon' },
]

export default function JackpotBanner() {
  return (
    <section aria-label="Jackpots" className="grid gap-3 sm:grid-cols-2">
      {jackpots.map((item) => (
        <article key={item.label} className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-brand-text">{item.label}</p>
          <p className="mt-1 text-xl font-black tabular-nums sm:text-2xl">{item.amount}</p>
          <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
        </article>
      ))}
    </section>
  )
}
