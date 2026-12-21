'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarClock, ChevronDown, ChevronUp, Search, ShieldCheck } from 'lucide-react'
import type { AdminMarketEvent } from '@/components/admin-dashboard'

export default function AdminMarketsPanel({ events }: { events: AdminMarketEvent[] }) {
  const [search, setSearch] = useState('')
  const [expandedEventId, setExpandedEventId] = useState(events[0]?.id ?? '')
  const [disabledByEvent, setDisabledByEvent] = useState<Record<string, number[]>>(() =>
    Object.fromEntries(events.map((event) => [event.id, event.disabled_market_ids ?? []])),
  )
  const [busyEventId, setBusyEventId] = useState('')
  const [message, setMessage] = useState('')
  const router = useRouter()

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return events
    return events.filter((event) => `${event.home_team} ${event.away_team} ${event.competition}`.toLocaleLowerCase().includes(query))
  }, [events, search])

  async function setMarketEnabled(event: AdminMarketEvent, marketId: number, enabled: boolean) {
    setBusyEventId(event.id)
    setMessage('')
    const previous = disabledByEvent[event.id] ?? event.disabled_market_ids ?? []
    const next = enabled ? previous.filter((id) => id !== marketId) : [...new Set([...previous, marketId])]
    setDisabledByEvent((current) => ({ ...current, [event.id]: next }))

    try {
      const response = await fetch('/api/admin/events/markets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: event.id, marketId, enabled }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Hali ya soko haikubadilishwa.')
      setDisabledByEvent((current) => ({ ...current, [event.id]: result.disabled_market_ids ?? next }))
      setMessage(enabled ? 'Soko limewashwa kwa mechi hii.' : 'Soko limezimwa na limefichwa kwa wateja.')
      router.refresh()
    } catch (error) {
      setDisabledByEvent((current) => ({ ...current, [event.id]: previous }))
      setMessage(error instanceof Error ? error.message : 'Hali ya soko haikubadilishwa.')
    } finally {
      setBusyEventId('')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-primary"><ShieldCheck aria-hidden="true" /><span className="text-xs font-black uppercase tracking-[0.14em]">Udhibiti wa masoko</span></div>
            <h2 className="mt-2 text-xl font-black">Masoko kwa kila mechi</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">Zima au washa soko moja kwa mechi moja. Masoko yaliyofungwa hufichwa kwenye ukurasa wa dau na kukataliwa tena na mfumo wakati wa kuweka dau.</p>
          </div>
          <label className="flex w-full flex-col gap-2 text-sm font-semibold sm:max-w-xs">
            Tafuta mechi
            <span className="relative">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Timu au ligi" className="min-h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm font-medium" />
            </span>
          </label>
        </div>
        {message && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{message}</p>}
      </section>

      {filteredEvents.length === 0 ? (
        <section className="rounded-xl border border-border bg-card px-5 py-12 text-center shadow-sm">
          <CalendarClock aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
          <h3 className="mt-3 text-lg font-black">{events.length === 0 ? 'Hakuna mechi zilizo wazi kwa sasa' : 'Hakuna mechi inayolingana'}</h3>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">{events.length === 0 ? 'Mechi mpya zitaonekana hapa zikishapatikana kwenye ratiba ya dau.' : 'Jaribu kutafuta kwa jina tofauti la timu au ligi.'}</p>
        </section>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredEvents.map((event) => {
            const disabledIds = disabledByEvent[event.id] ?? event.disabled_market_ids ?? []
            const groups = Array.from(event.odds_markets.reduce((map, market) => {
              const key = `${market.market_id}:${market.market_name}`
              map.set(key, [...(map.get(key) ?? []), market])
              return map
            }, new Map<string, typeof event.odds_markets>()).entries())
            const enabledCount = groups.filter(([, markets]) => !disabledIds.includes(markets[0].market_id)).length
            const isExpanded = expandedEventId === event.id
            const kickoff = new Date(event.starts_at).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'short' })

            return (
              <article key={event.id} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <button type="button" aria-expanded={isExpanded} aria-controls={`admin-event-markets-${event.id}`} onClick={() => setExpandedEventId(isExpanded ? '' : event.id)} className="flex min-h-20 w-full flex-wrap items-center justify-between gap-4 px-4 py-4 text-left sm:px-5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-black sm:text-base">{event.home_team} <span className="font-semibold text-muted-foreground">dhidi ya</span> {event.away_team}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><span>{event.competition}</span><span>{kickoff}</span></span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">{enabledCount}/{groups.length} masoko wazi</span>
                    {isExpanded ? <ChevronUp aria-hidden="true" className="size-5 text-muted-foreground" /> : <ChevronDown aria-hidden="true" className="size-5 text-muted-foreground" />}
                  </span>
                </button>
                {isExpanded && <div id={`admin-event-markets-${event.id}`} className="border-t border-border bg-background p-3 sm:p-4">
                  {groups.length === 0 ? <p className="py-5 text-center text-sm text-muted-foreground">Mechi hii bado haina masoko yenye odds.</p> : <div className="grid gap-3 xl:grid-cols-2">
                    {groups.map(([key, markets]) => {
                      const marketId = markets[0].market_id
                      const enabled = !disabledIds.includes(marketId)
                      return <section key={key} className="rounded-lg border border-border bg-card p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <h3 className="text-sm font-black leading-relaxed">{markets[0].market_name}</h3>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{markets.length} machaguo · odds za sasa</p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${enabled ? 'Zima' : 'Washa'} soko ${markets[0].market_name} kwa ${event.home_team} dhidi ya ${event.away_team}`}
                            disabled={busyEventId === event.id}
                            onClick={() => setMarketEnabled(event, marketId, !enabled)}
                            className={`relative inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-black transition disabled:cursor-wait disabled:opacity-60 ${enabled ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'}`}
                          >
                            <span className={`size-2 rounded-full ${enabled ? 'bg-primary' : 'bg-muted-foreground'}`} aria-hidden="true" />
                            {enabled ? 'Wazi' : 'Limezimwa'}
                          </button>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">{markets.slice(0, 8).map((market) => <span key={`${market.market_id}:${market.outcome}`} className="rounded-md bg-background px-2.5 py-1.5 text-xs text-muted-foreground">{market.outcome} <span className="ml-1 font-bold text-foreground">{market.odds.toFixed(2)}</span></span>)}{markets.length > 8 && <span className="px-2 py-1.5 text-xs text-muted-foreground">+{markets.length - 8} zaidi</span>}</div>
                      </section>
                    })}
                  </div>}
                </div>}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
