import { isSportybetCorrectScoreOutcome, MAX_CORRECT_SCORE_ODDS, type OddsMarket } from '@/lib/markets'

/**
 * Model odds for fixtures that have no bookmaker prices (ported from KEKABET).
 *
 * Each team's goals for/against per game in its league table give attack and
 * defence ratings (shrunk towards the league average so a few games don't
 * swing them), which give expected goals for a Poisson score grid with home
 * advantage. Every market is priced from that grid with its own margin, so the
 * prices of any complete set of outcomes always add up to more than 100%.
 */

export type LeagueTableRow = { teamId: number; played: number; goalsFor: number; goalsAgainst: number }

const MAX_GOALS = 10
const MIN_PLAYED = 4
const SHRINK_GAMES = 5
const HOME_ADVANTAGE = 1.12
const AWAY_ADJUSTMENT = 0.9
const MIN_ODDS = 1.03
const MAX_RESULT_ODDS = 15
const MAX_OTHER_ODDS = 25
const OVER_UNDER_LINES = [0.5, 1.5, 2.5, 3.5, 4.5]
const CORRECT_SCORE_MAX_GOALS = 10

const TEAM_TOTAL_LINES = [0.5, 1.5, 2.5]
const EXACT_TOTAL_MAX = 6
const MAX_COMBO_ODDS = 50

const MARGIN = { result: 0.1, double: 0.07, btts: 0.08, goals: 0.08, correctScore: 0.2, exactTotal: 0.15, combo: 0.12 } as const

function poisson(lambda: number) {
  const probabilities = [Math.exp(-lambda)]
  for (let goals = 1; goals <= MAX_GOALS; goals++) {
    probabilities.push((probabilities[goals - 1] * lambda) / goals)
  }
  return probabilities
}

function scoreGrid(homeGoals: number, awayGoals: number) {
  const home = poisson(homeGoals)
  const away = poisson(awayGoals)
  const grid = home.map((homeProbability) => away.map((awayProbability) => homeProbability * awayProbability))
  const total = grid.flat().reduce((sum, value) => sum + value, 0)
  return grid.map((row) => row.map((value) => value / total))
}

function sumGrid(grid: number[][], include: (home: number, away: number) => boolean) {
  let probability = 0
  for (let home = 0; home <= MAX_GOALS; home++) {
    for (let away = 0; away <= MAX_GOALS; away++) {
      if (include(home, away)) probability += grid[home][away]
    }
  }
  return probability
}

function price(probability: number, margin: number, maxOdds: number, capAtMaximum = false) {
  if (!(probability > 0)) return null
  const odds = Math.floor((1 / (probability * (1 + margin))) * 100) / 100
  if (odds < MIN_ODDS) return null
  if (odds > maxOdds) return capAtMaximum ? maxOdds : null
  return odds
}

export function expectedGoals(table: LeagueTableRow[], homeTeamId: number, awayTeamId: number) {
  const played = table.reduce((sum, row) => sum + row.played, 0)
  if (played <= 0) return null
  const leagueAverage = table.reduce((sum, row) => sum + row.goalsFor, 0) / played
  if (!(leagueAverage > 0.3)) return null

  const home = table.find((row) => row.teamId === homeTeamId)
  const away = table.find((row) => row.teamId === awayTeamId)
  if (!home || !away || home.played < MIN_PLAYED || away.played < MIN_PLAYED) return null

  const rating = (row: LeagueTableRow) => ({
    attack: (row.goalsFor + leagueAverage * SHRINK_GAMES) / (row.played + SHRINK_GAMES) / leagueAverage,
    defence: (row.goalsAgainst + leagueAverage * SHRINK_GAMES) / (row.played + SHRINK_GAMES) / leagueAverage,
  })
  const homeRating = rating(home)
  const awayRating = rating(away)
  const clamp = (value: number) => Math.min(4, Math.max(0.2, value))
  return {
    home: clamp(leagueAverage * HOME_ADVANTAGE * homeRating.attack * awayRating.defence),
    away: clamp(leagueAverage * AWAY_ADJUSTMENT * awayRating.attack * homeRating.defence),
  }
}

export function buildEstimatedCorrectScoreMarkets(
  homeOdds: number | null,
  drawOdds: number | null,
  awayOdds: number | null,
  currentHomeScore = 0,
  currentAwayScore = 0,
): OddsMarket[] {
  const validOdds = [homeOdds, drawOdds, awayOdds].every((odds) => typeof odds === 'number' && Number.isFinite(odds) && odds > 1 && odds <= 1000)
  if (!validOdds || !Number.isInteger(currentHomeScore) || !Number.isInteger(currentAwayScore) || currentHomeScore < 0 || currentAwayScore < 0) return []

  const implied = [homeOdds!, drawOdds!, awayOdds!].map((odds) => 1 / odds)
  const totalImplied = implied.reduce((sum, probability) => sum + probability, 0)
  const target = implied.map((probability) => probability / totalImplied)
  const probabilitiesFor = (homeGoals: number, awayGoals: number) => {
    const grid = scoreGrid(homeGoals, awayGoals)
    let home = 0
    let draw = 0
    let away = 0
    for (let h = 0; h <= MAX_GOALS; h++) {
      for (let a = 0; a <= MAX_GOALS; a++) {
        const finalHome = currentHomeScore + h
        const finalAway = currentAwayScore + a
        if (finalHome > finalAway) home += grid[h][a]
        else if (finalHome === finalAway) draw += grid[h][a]
        else away += grid[h][a]
      }
    }
    return [home, draw, away]
  }

  let bestHomeGoals = 1.4
  let bestAwayGoals = 1.1
  let bestError = Number.POSITIVE_INFINITY
  const findBest = (homeValues: number[], awayValues: number[]) => {
    for (const homeGoals of homeValues) {
      for (const awayGoals of awayValues) {
        const probabilities = probabilitiesFor(homeGoals, awayGoals)
        const error = probabilities.reduce((sum, probability, index) => sum + (probability - target[index]) ** 2, 0)
        if (error < bestError) {
          bestError = error
          bestHomeGoals = homeGoals
          bestAwayGoals = awayGoals
        }
      }
    }
  }
  findBest(Array.from({ length: 14 }, (_, index) => 0.2 + index * 0.3), Array.from({ length: 14 }, (_, index) => 0.2 + index * 0.3))
  findBest(
    Array.from({ length: 13 }, (_, index) => Math.max(0.1, bestHomeGoals - 0.3 + index * 0.05)),
    Array.from({ length: 13 }, (_, index) => Math.max(0.1, bestAwayGoals - 0.3 + index * 0.05)),
  )

  const grid = scoreGrid(bestHomeGoals, bestAwayGoals)
  const markets: OddsMarket[] = []
  let listedProbability = 0
  for (let home = 0; home <= CORRECT_SCORE_MAX_GOALS; home++) {
    for (let away = 0; away <= CORRECT_SCORE_MAX_GOALS; away++) {
      const outcome = `${currentHomeScore + home}:${currentAwayScore + away}`
      if (!isSportybetCorrectScoreOutcome(outcome)) continue
      listedProbability += grid[home][away]
      const odds = price(grid[home][away], MARGIN.correctScore, MAX_CORRECT_SCORE_ODDS, true)
      if (odds) markets.push({ market_id: 10, market_name: 'Correct Score', outcome, odds })
    }
  }
  const otherOdds = price(Math.max(0, 1 - listedProbability), MARGIN.correctScore, MAX_CORRECT_SCORE_ODDS, true)
  if (otherOdds) markets.push({ market_id: 10, market_name: 'Correct Score', outcome: 'Other', odds: otherOdds })
  return markets
}

export function buildModelMarkets(homeGoals: number, awayGoals: number): OddsMarket[] {
  const grid = scoreGrid(homeGoals, awayGoals)
  const homeWin = sumGrid(grid, (home, away) => home > away)
  const draw = sumGrid(grid, (home, away) => home === away)
  const awayWin = sumGrid(grid, (home, away) => home < away)
  const bothScore = sumGrid(grid, (home, away) => home > 0 && away > 0)

  const markets: OddsMarket[] = []
  const add = (marketId: number, marketName: string, outcome: string, probability: number, margin: number, maxOdds = MAX_OTHER_ODDS, capAtMaximum = false) => {
    const odds = price(probability, margin, maxOdds, capAtMaximum)
    if (odds) markets.push({ market_id: marketId, market_name: marketName, outcome, odds })
  }

  add(1, 'Match Result (1X2)', 'Home', homeWin, MARGIN.result, MAX_RESULT_ODDS)
  add(1, 'Match Result (1X2)', 'Draw', draw, MARGIN.result, MAX_RESULT_ODDS)
  add(1, 'Match Result (1X2)', 'Away', awayWin, MARGIN.result, MAX_RESULT_ODDS)
  if (markets.length < 3) return []

  add(12, 'Double Chance', 'Home or Draw', homeWin + draw, MARGIN.double)
  add(12, 'Double Chance', 'Home or Away', homeWin + awayWin, MARGIN.double)
  add(12, 'Double Chance', 'Draw or Away', draw + awayWin, MARGIN.double)
  add(8, 'Both Teams To Score (BTTS)', 'Yes', bothScore, MARGIN.btts)
  add(8, 'Both Teams To Score (BTTS)', 'No', 1 - bothScore, MARGIN.btts)
  for (const line of OVER_UNDER_LINES) {
    const over = sumGrid(grid, (home, away) => home + away > line)
    add(5, 'Goals Over/Under', `Over ${line}`, over, MARGIN.goals)
    add(5, 'Goals Over/Under', `Under ${line}`, 1 - over, MARGIN.goals)
  }
  let listedScoreProbability = 0
  for (let home = 0; home <= CORRECT_SCORE_MAX_GOALS; home++) {
    for (let away = 0; away <= CORRECT_SCORE_MAX_GOALS; away++) {
      const outcome = `${home}:${away}`
      if (!isSportybetCorrectScoreOutcome(outcome)) continue
      listedScoreProbability += grid[home][away]
      add(10, 'Correct Score', outcome, grid[home][away], MARGIN.correctScore, MAX_CORRECT_SCORE_ODDS, true)
    }
  }
  add(10, 'Correct Score', 'Other', Math.max(0, 1 - listedScoreProbability), MARGIN.correctScore, MAX_CORRECT_SCORE_ODDS, true)

  // Every market below is settled from the full-time score only (see gradeModelMarket in fixture-scores.ts).
  if (draw < 1) {
    add(120, 'Draw No Bet', 'Home', homeWin / (1 - draw), MARGIN.double)
    add(120, 'Draw No Bet', 'Away', awayWin / (1 - draw), MARGIN.double)
  }
  for (const line of TEAM_TOTAL_LINES) {
    const homeOver = sumGrid(grid, (home) => home > line)
    const awayOver = sumGrid(grid, (_, away) => away > line)
    add(121, 'Home Team Total Goals', `Over ${line}`, homeOver, MARGIN.goals)
    add(121, 'Home Team Total Goals', `Under ${line}`, 1 - homeOver, MARGIN.goals)
    add(122, 'Away Team Total Goals', `Over ${line}`, awayOver, MARGIN.goals)
    add(122, 'Away Team Total Goals', `Under ${line}`, 1 - awayOver, MARGIN.goals)
  }
  const odd = sumGrid(grid, (home, away) => (home + away) % 2 === 1)
  add(123, 'Total Goals Odd/Even', 'Odd', odd, MARGIN.goals)
  add(123, 'Total Goals Odd/Even', 'Even', 1 - odd, MARGIN.goals)
  for (let total = 0; total <= EXACT_TOTAL_MAX; total++) {
    const probability = total === EXACT_TOTAL_MAX ? sumGrid(grid, (home, away) => home + away >= total) : sumGrid(grid, (home, away) => home + away === total)
    add(124, 'Exact Total Goals', total === EXACT_TOTAL_MAX ? `${total}+` : String(total), probability, MARGIN.exactTotal, MAX_COMBO_ODDS)
  }

  const sides = [
    { label: 'Home', test: (home: number, away: number) => home > away },
    { label: 'Draw', test: (home: number, away: number) => home === away },
    { label: 'Away', test: (home: number, away: number) => home < away },
  ]
  for (const side of sides) {
    add(125, 'Result & Total Goals 2.5', `${side.label} & Over 2.5`, sumGrid(grid, (home, away) => side.test(home, away) && home + away > 2.5), MARGIN.combo, MAX_COMBO_ODDS)
    add(125, 'Result & Total Goals 2.5', `${side.label} & Under 2.5`, sumGrid(grid, (home, away) => side.test(home, away) && home + away < 2.5), MARGIN.combo, MAX_COMBO_ODDS)
  }
  for (const side of sides) {
    add(126, 'Result & BTTS', `${side.label} & Yes`, sumGrid(grid, (home, away) => side.test(home, away) && home > 0 && away > 0), MARGIN.combo, MAX_COMBO_ODDS)
    add(126, 'Result & BTTS', `${side.label} & No`, sumGrid(grid, (home, away) => side.test(home, away) && (home === 0 || away === 0)), MARGIN.combo, MAX_COMBO_ODDS)
  }
  for (const side of sides) {
    add(127, 'Handicap Home -1', side.label, sumGrid(grid, (home, away) => side.test(home - 1, away)), MARGIN.result)
    add(128, 'Handicap Away -1', side.label, sumGrid(grid, (home, away) => side.test(home, away - 1)), MARGIN.result)
  }
  add(129, 'Win To Nil', 'Home', sumGrid(grid, (home, away) => home > away && away === 0), MARGIN.result)
  add(129, 'Win To Nil', 'Away', sumGrid(grid, (home, away) => away > home && home === 0), MARGIN.result)
  return markets
}
