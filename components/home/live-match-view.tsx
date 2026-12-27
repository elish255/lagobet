'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, Lock, Search } from 'lucide-react'
import TeamCrest from '@/components/home/team-crest'
import { OddsValue, type OddsMovement } from '@/components/home/market-odds'
import { groupMarketsByName, isCorrectScoreMarket, isSportybetCorrectScoreOutcome, marketCategories, matchesMarketCategory, type OddsMarket } from '@/lib/markets'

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
  kickoffLabel: string
  markets: OddsMarket[]
  loading?: boolean
  loadError?: boolean
  onRetry?: () => void
  isSelected: (market: OddsMarket) => boolean
  isLocked: (market: OddsMarket) => boolean
  movementOf: (market: OddsMarket) => OddsMovement | undefined
  onToggle: (market: OddsMarket) => void
  onBack: () => void
}

const TAB_LABELS: Record<string, string> = {
  all: 'Zote',
  result: 'Matokeo',
  double: 'Nafasi mbili',
  goals: 'Magoli',
  btts: 'GG/NG',
  handicap: 'Handicap',
  score: 'Matokeo kamili',
  other: 'Mengine',
}
const TAB_ORDER = ['all', 'result', 'goals', 'btts', 'double', 'handicap', 'score', 'other']
const GROUP_PRIORITY = ['result', 'double', 'goals', 'btts', 'handicap', 'score', 'other']

function groupPriority(market: OddsMarket) {
  if (/draw no bet/i.test(market.market_name)) return 1.5
  const index = GROUP_PRIORITY.findIndex((key) => matchesMarketCategory(key, market))
  return index === -1 ? GROUP_PRIORITY.length : index
}

function outcomeLabel(outcome: string, match: LiveMatch) {
  return outcome
    .replace(/\bHome\b/g, match.home_team)
    .replace(/\bAway\b/g, match.away_team)
    .replace(/\bDraw\b/g, 'Sare')
    .replace(/ or /g, ' au ')
}

function columnsFor(markets: OddsMarket[]) {
  if (markets.length === 3 || markets.some((market) => /correct score|exact score/i.test(market.market_name))) return 'grid-cols-3'
  return 'grid-cols-2'
}

function TeamBadge({ name, align }: { name: string; align: 'start' | 'end' }) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col gap-2 ${align === 'start' ? 'items-start text-left' : 'items-end text-right'}`}>
      <span className="grid size-14 place-items-center rounded-full bg-card">
        <TeamCrest name={name} size={32} />
      </span>
      <span className="line-clamp-2 w-full text-sm font-bold leading-tight text-on-media" title={name}>{name}</span>
    </div>
  )
}

function OutcomeButton({ market, label, selected, locked, movement, onToggle }: { market: OddsMarket; label: string; selected: boolean; locked: boolean; movement?: OddsMovement; onToggle: () => void }) {
  return (
    <button
      type="button"
      disabled={locked}
      aria-pressed={selected}
      aria-label={`${market.market_name}: ${label}, odds ${market.odds.toFixed(2)}`}
      onClick={onToggle}
      className={`flex min-h-13 min-w-0 flex-col items-center justify-center gap-1 border px-1.5 py-1.5 transition disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-odds-selected bg-odds-selected text-on-media' : 'border-border bg-odds-cell text-odds-ink hover:brightness-95'}`}
    >
      <span className={`w-full truncate text-center text-[11px] font-semibold leading-none ${selected ? 'text-primary-foreground' : 'text-muted-foreground'}`}>{label}</span>
      <span className="font-mono text-sm font-bold leading-none">
        {locked ? <Lock size={13} aria-hidden="true" /> : <OddsValue odds={market.odds} movement={movement} selected={selected} />}
      </span>
    </button>
  )
}

type CorrectScoreGridProps = {
  id: string
  match: LiveMatch
  markets: OddsMarket[]
  isSelected: (market: OddsMarket) => boolean
  isLocked: (market: OddsMarket) => boolean
  movementOf: (market: OddsMarket) => OddsMovement | undefined
  onToggle: (market: OddsMarket) => void
}

function CorrectScoreColumns({ id, match, markets, isSelected, isLocked, movementOf, onToggle }: CorrectScoreGridProps) {
  const homeWins: OddsMarket[] = []
  const draws: OddsMarket[] = []
  const awayWins: OddsMarket[] = []
  const other: OddsMarket[] = []

  for (const market of markets) {
    const score = /^(\d+)\s*:\s*(\d+)$/.exec(market.outcome.trim())
    if (!score) {
      other.push(market)
      continue
    }
    const home = Number(score[1])
    const away = Number(score[2])
    if (home > away) homeWins.push(market)
    else if (home === away) draws.push(market)
    else awayWins.push(market)
  }

  const compareScores = (left: OddsMarket, right: OddsMarket, primary: 'home' | 'away') => {
    const leftScore = /^(\d+)\s*:\s*(\d+)$/.exec(left.outcome.trim())!
    const rightScore = /^(\d+)\s*:\s*(\d+)$/.exec(right.outcome.trim())!
    const leftHome = Number(leftScore[1])
    const leftAway = Number(leftScore[2])
    const rightHome = Number(rightScore[1])
    const rightAway = Number(rightScore[2])
    return primary === 'away'
      ? leftAway - rightAway || leftHome - rightHome
      : leftHome - rightHome || leftAway - rightAway
  }

  homeWins.sort((left, right) => compareScores(left, right, 'away'))
  draws.sort((left, right) => compareScores(left, right, 'home'))
  awayWins.sort((left, right) => compareScores(left, right, 'home'))

  const columns = [
    { label: match.home_team, outcomes: homeWins },
    { label: 'Sare', outcomes: draws },
    { label: match.away_team, outcomes: awayWins },
  ]
  const renderOutcome = (market: OddsMarket) => {
    const selected = isSelected(market)
    const locked = isLocked(market)
    return (
      <button
        key={`${market.market_id}:${market.outcome}`}
        type="button"
        disabled={locked}
        aria-pressed={selected}
        aria-label={`${market.market_name}: ${outcomeLabel(market.outcome, match)}, odds ${market.odds.toFixed(2)}`}
        onClick={() => onToggle(market)}
        className={`flex min-h-12 min-w-0 items-center justify-between gap-1.5 border px-2 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-odds-selected bg-odds-selected text-on-media' : 'border-border bg-odds-cell text-odds-ink hover:brightness-95'}`}
      >
        <span className={`truncate text-xs font-semibold leading-none ${selected ? 'text-primary-foreground' : 'text-muted-foreground'}`}>{market.outcome}</span>
        <span className="shrink-0 font-mono text-xs font-bold leading-none">
          {locked ? <Lock size={13} aria-hidden="true" /> : <OddsValue odds={market.odds} movement={movementOf(market)} selected={selected} />}
        </span>
      </button>
    )
  }

  return (
    <div id={id} className="grid grid-cols-3 gap-2 border-t border-border p-2">
      {columns.map((column) => (
        <section key={column.label} className="min-w-0">
          <h4 className="mb-2 truncate px-1 text-center text-[10px] font-bold uppercase tracking-wide text-muted-foreground" title={column.label}>{column.label}</h4>
          <div className="flex flex-col gap-1.5">{column.outcomes.map(renderOutcome)}</div>
        </section>
      ))}
      {other.length > 0 && <div className="col-span-3 grid gap-1.5 border-t border-border pt-2">{other.map(renderOutcome)}</div>}
    </div>
  )
}

export default function LiveMatchView({ match, isLive, minuteLabel, kickoffLabel, markets, loading, loadError, onRetry, isSelected, isLocked, movementOf, onToggle, onBack }: Props) {
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<string[]>([])
  const backButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    backButtonRef.current?.focus({ preventScroll: true })
  }, [match.id])

  const visibleMarkets = useMemo(() => markets.filter((market) =>
    !isCorrectScoreMarket(market) || isSportybetCorrectScoreOutcome(market.outcome),
  ), [markets])
  const tabs = useMemo(() => TAB_ORDER
    .filter((key) => key === 'all' || visibleMarkets.some((market) => matchesMarketCategory(key, market)))
    .map((key) => ({ key, label: TAB_LABELS[key] ?? marketCategories.find((item) => item.key === key)?.label ?? key, count: key === 'all' ? groupMarketsByName(visibleMarkets).length : groupMarketsByName(visibleMarkets.filter((market) => matchesMarketCategory(key, market))).length })), [visibleMarkets])
  const activeCategory = tabs.some((item) => item.key === category) ? category : 'all'
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const marketGroups = useMemo(() => groupMarketsByName(visibleMarkets.filter((market) =>
    matchesMarketCategory(activeCategory, market) &&
    (!normalizedQuery || `${market.market_name} ${market.outcome}`.toLocaleLowerCase().includes(normalizedQuery)),
  )).sort(([, left], [, right]) => groupPriority(left[0]) - groupPriority(right[0])), [visibleMarkets, activeCategory, normalizedQuery])
  const fixture = `${match.home_team} dhidi ya ${match.away_team}`
  const hasScore = match.home_score != null && match.away_score != null

  function toggleGroup(key: string) {
    setCollapsed((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
  }

  return (
    <section aria-labelledby="match-title" className="flex min-h-[calc(100vh-3.25rem)] flex-col pb-16 motion-safe:animate-[lagobet-fade-in_0.2s_ease-out] xl:pb-6">
      {loading && <p role="status" className="bg-card px-4 py-3 text-sm text-muted-foreground">Inapakia masoko yote, pamoja na Correct Score inapopatikana...</p>}
      {loadError && <div role="alert" className="bg-card px-4 py-3 text-sm"><p>Masoko yote hayajapakiwa. Yanayoonekana ni muhtasari tu.</p><button type="button" onClick={onRetry} className="mt-2 font-bold underline">Jaribu kupakia masoko tena</button></div>}
      <div className="flex items-center gap-1 border-b border-border bg-card px-1">
        <button ref={backButtonRef} type="button" onClick={onBack} aria-label="Rudi kwenye mechi" className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:text-foreground">
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-muted-foreground">{match.competition}</p>
      </div>

      <header className="bg-brand-deep px-4 pb-5 pt-4">
        <h2 id="match-title" className="sr-only">{fixture}</h2>
        <div className="flex items-start gap-3">
          <TeamBadge name={match.home_team} align="start" />
          <div className="flex shrink-0 flex-col items-center gap-2 pt-2">
            {isLive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-crash px-2.5 py-1 text-[11px] font-black uppercase leading-none tracking-wide text-on-media">
                <span className="size-1.5 rounded-full bg-on-media motion-safe:animate-pulse" aria-hidden="true" />
                {minuteLabel ?? 'Live'}
              </span>
            ) : (
              <span className="text-[11px] font-bold uppercase tracking-wider text-on-media/70">{kickoffLabel}</span>
            )}
            <p className="font-mono text-4xl font-bold leading-none tabular-nums text-on-media">
              {hasScore ? (
                <>
                  <span className="sr-only">Matokeo: </span>
                  {match.home_score}<span className="px-2 text-on-media/50" aria-hidden="true">:</span><span className="sr-only"> kwa </span>{match.away_score}
                </>
              ) : (
                <span className="text-2xl text-on-media/60">VS</span>
              )}
            </p>
          </div>
          <TeamBadge name={match.away_team} align="end" />
        </div>
      </header>

      {markets.length === 0 ? (
        <p className="px-4 py-16 text-center text-base text-muted-foreground">
          {isLive ? 'Hakuna masoko kwa sasa' : 'Masoko ya mechi hii yamefungwa.'}
        </p>
      ) : (
        <>
          <nav className="no-scrollbar sticky top-13 z-10 flex overflow-x-auto border-b border-border bg-card" aria-label="Aina za masoko">
            {tabs.map((tab) => (
              <button key={tab.key} type="button" onClick={() => setCategory(tab.key)} aria-pressed={activeCategory === tab.key} className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-3 text-xs font-bold uppercase tracking-wide transition ${activeCategory === tab.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
                {tab.label}
                <span className={`rounded px-1 font-mono text-[10px] tabular-nums ${activeCategory === tab.key ? 'bg-primary text-primary-foreground' : 'bg-surface'}`}>{tab.count}</span>
              </button>
            ))}
          </nav>

          <div className="flex flex-col gap-2 px-2 pt-2">
            <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-muted-foreground focus-within:border-primary">
              <Search size={15} aria-hidden="true" className="shrink-0" />
              <span className="sr-only">Tafuta soko</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tafuta soko" className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground" />
            </label>

            {marketGroups.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Hakuna soko linalolingana.</p>
            ) : marketGroups.map(([groupKey, groupMarkets]) => {
              const open = !collapsed.includes(groupKey)
              const panelId = `market-${match.id}-${groupKey.replace(/[^a-z0-9]/gi, '-')}`
              const selectedCount = groupMarkets.filter(isSelected).length
              return (
                <section key={groupKey} className="overflow-hidden rounded-lg border border-border bg-card">
                  <h3>
                    <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => toggleGroup(groupKey)} className="flex min-h-11 w-full items-center gap-2 px-3 text-left">
                      <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{groupMarkets[0].market_name}</span>
                      {selectedCount > 0 && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">{selectedCount}</span>}
                      <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                  </h3>
                  {open && (matchesMarketCategory('score', groupMarkets[0]) ? (
                    <CorrectScoreColumns id={panelId} match={match} markets={groupMarkets} isSelected={isSelected} isLocked={isLocked} movementOf={movementOf} onToggle={onToggle} />
                  ) : (
                    <div id={panelId} className={`grid gap-1.5 border-t border-border p-2 ${columnsFor(groupMarkets)}`}>
                      {groupMarkets.map((market) => (
                        <OutcomeButton
                          key={`${market.market_id}:${market.outcome}`}
                          market={market}
                          label={outcomeLabel(market.outcome, match)}
                          selected={isSelected(market)}
                          locked={isLocked(market)}
                          movement={movementOf(market)}
                          onToggle={() => onToggle(market)}
                        />
                      ))}
                    </div>
                  ))}
                </section>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}
