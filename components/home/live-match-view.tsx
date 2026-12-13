'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import TeamCrest from '@/components/home/team-crest'
import { MarketOutcomeButton, pillClass, type OddsMovement } from '@/components/home/market-odds'
import { groupMarketsByName, marketCategories, matchesMarketCategory, type OddsMarket } from '@/lib/markets'

type LiveMatch = {
  id: string
  competition: string
  home_team: string
  away_team: string
  home_score?: number | null
  away_score?: number | null
}

type Props = {
  match: LiveMatch
  isLive: boolean
  minuteLabel: string | null
  markets: OddsMarket[]
  isSelected: (market: OddsMarket) => boolean
  isLocked: (market: OddsMarket) => boolean
  movementOf: (market: OddsMarket) => OddsMovement | undefined
  onToggle: (market: OddsMarket) => void
  onBack: () => void
}

const badgeClass = 'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-black uppercase leading-none tracking-wide'

function TeamBadge({ name }: { name: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2.5">
      <span className="grid size-16 place-items-center rounded-full border border-border bg-surface">
        <TeamCrest name={name} size={34} />
      </span>
      <span className="w-full truncate text-center text-sm font-bold" title={name}>{name}</span>
    </div>
  )
}

export default function LiveMatchView({ match, isLive, minuteLabel, markets, isSelected, isLocked, movementOf, onToggle, onBack }: Props) {
  const [category, setCategory] = useState('all')
  const backButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    backButtonRef.current?.focus({ preventScroll: true })
  }, [match.id])

  const categories = marketCategories.filter((item) => item.key === 'all' || markets.some((market) => matchesMarketCategory(item.key, market)))
  const activeCategory = categories.some((item) => item.key === category) ? category : 'all'
  const marketGroups = groupMarketsByName(markets.filter((market) => matchesMarketCategory(activeCategory, market)))
  const marketCount = groupMarketsByName(markets).length
  const fixture = `${match.home_team} dhidi ya ${match.away_team}`

  return (
    <section aria-labelledby="live-match-title" className="flex min-h-[calc(100vh-3.25rem)] flex-col gap-3 px-2 pb-16 pt-1 motion-safe:animate-[lagobet-fade-in_0.2s_ease-out] xl:pb-6">
      <button ref={backButtonRef} type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-1 self-start rounded-lg pr-3 text-sm font-semibold text-muted-foreground transition hover:text-foreground">
        <ChevronLeft size={20} aria-hidden="true" />
        Rudi
      </button>

      <article className="overflow-hidden rounded-2xl border border-l-4 border-border border-l-crash bg-card">
        <div className="flex flex-col gap-5 px-4 pb-5 pt-4">
          <header className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-medium text-muted-foreground">{match.competition}</p>
            <div className="flex shrink-0 items-center gap-1.5">
              {isLive && minuteLabel && <span className={`${badgeClass} border-crash/30 bg-crash/10 font-mono tabular-nums text-crash`}>{minuteLabel}</span>}
              {isLive ? (
                <span className={`${badgeClass} border-crash/30 bg-crash/10 text-crash`}>
                  <span className="size-1.5 rounded-full bg-crash motion-safe:animate-pulse" aria-hidden="true" />
                  Live
                </span>
              ) : (
                <span className={`${badgeClass} border-border bg-surface text-muted-foreground`}>Haipo live</span>
              )}
            </div>
          </header>

          <h2 id="live-match-title" className="sr-only">{fixture}</h2>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
            <TeamBadge name={match.home_team} />
            <p className="flex h-16 items-center gap-2.5 font-mono text-5xl font-bold leading-none tabular-nums">
              <span className="sr-only">Matokeo:</span>
              <span>{match.home_score ?? '–'}</span>
              <span className="h-1 w-4 rounded-full bg-crash/50" aria-hidden="true" />
              <span className="sr-only">kwa</span>
              <span>{match.away_score ?? '–'}</span>
            </p>
            <TeamBadge name={match.away_team} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-3 text-sm">
          <p className="text-muted-foreground">{`${marketCount} masoko · ${markets.length} machaguo`}</p>
          {isLive && (
            <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-crash">
              <span className="size-1.5 rounded-full bg-crash" aria-hidden="true" />
              Live odds
            </p>
          )}
        </div>
      </article>

      {markets.length === 0 ? (
        <p className="px-4 py-16 text-center text-base text-muted-foreground">
          {isLive ? 'Hakuna masoko kwa sasa' : 'Mechi hii haipo live tena. Masoko yamefungwa.'}
        </p>
      ) : (
        <>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-card p-2" role="group" aria-label="Aina za masoko">
            {categories.map((item) => (
              <button key={item.key} type="button" onClick={() => setCategory(item.key)} aria-pressed={activeCategory === item.key} className={pillClass(activeCategory === item.key)}>
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2" role="group" aria-label={`Masoko ya ${fixture}`}>
            {marketGroups.map(([groupKey, groupMarkets]) => (
              <section key={groupKey} className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3">
                <h3 className="text-xs font-bold">{groupMarkets[0].market_name}</h3>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {groupMarkets.map((market) => (
                    <MarketOutcomeButton
                      key={`${market.market_id}:${market.outcome}`}
                      market={market}
                      selected={isSelected(market)}
                      locked={isLocked(market)}
                      movement={movementOf(market)}
                      onToggle={() => onToggle(market)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
