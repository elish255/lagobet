import 'server-only'
import type { createAdminClient } from '@/lib/supabase/admin'
import type { JackpotEntrySummary, JackpotMatch } from '@/lib/jackpot'

// SELECT-only snapshot shared by the customer account and admin inspection.
// Do not ensure accounts, reconcile payments, settle bets or mint sessions here.
export async function loadAccountView(
  supabase: ReturnType<typeof createAdminClient>,
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
) {
  const [profileResult, walletResult, depositsResult, betsResult, hiddenBetsResult, transactionsResult, withdrawalsResult, jackpotEntriesResult] = await Promise.all([
    supabase.from('lagobet_profiles').select('display_name, username, referral_code, sms_opt_out').eq('user_id', userId).maybeSingle(),

    supabase.from('lagobet_wallets').select('balance_tzs').eq('user_id', userId).maybeSingle(),
    supabase.from('lagobet_deposits').select('id, amount_tzs, status, created_at, provider_reference').eq('user_id', userId).order('created_at', { ascending: false }).limit(10),
    supabase.from('lagobet_bets').select('id, stake_tzs, total_odds, possible_payout_tzs, status, created_at, cashed_out_at, cashout_tzs').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    supabase.from('lagobet_bet_history_hidden').select('bet_id').eq('user_id', userId),
    supabase.from('lagobet_wallet_transactions').select('id, kind, delta_tzs, balance_after_tzs, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    supabase.from('lagobet_withdrawals').select('id, amount_tzs, status, created_at, provider_reference').eq('user_id', userId).order('created_at', { ascending: false }).limit(10),
    admin.from('lagobet_jackpot_entries').select('id, jackpot_id, picks, stake_tzs, status, correct_count, payout_tzs, created_at, lagobet_jackpots(title)').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
  ])

  if ([profileResult, walletResult, depositsResult, betsResult, hiddenBetsResult, transactionsResult, withdrawalsResult, jackpotEntriesResult].some((result) => result.error)) {
    throw new Error('Taarifa za akaunti hazipatikani kwa sasa. Jaribu tena.')
  }

  const entryRows = jackpotEntriesResult.data ?? []
  const eventIds = [...new Set(entryRows.flatMap((row) => (row.picks as JackpotEntrySummary['picks']).map((pick) => pick.event_id)))]
  const { data: events } = eventIds.length > 0
    ? await admin.from('lagobet_events').select('id, competition, home_team, away_team, starts_at').in('id', eventIds)
    : { data: [] }
  const matchById = new Map((events ?? []).map((event) => [event.id, event as JackpotMatch]))

  const jackpotEntries: JackpotEntrySummary[] = entryRows.map((row) => {
    const parent = row.lagobet_jackpots as unknown as { title: string } | { title: string }[] | null
    const title = Array.isArray(parent) ? parent[0]?.title : parent?.title
    const picks = row.picks as JackpotEntrySummary['picks']
    return {
      id: row.id,
      jackpot_id: row.jackpot_id,
      jackpot_title: title ?? 'Jackpot',
      picks,
      stake_tzs: Number(row.stake_tzs),
      status: row.status as JackpotEntrySummary['status'],
      correct_count: row.correct_count,
      payout_tzs: Number(row.payout_tzs),
      created_at: row.created_at,
      matches: picks.map((pick) => matchById.get(pick.event_id)).filter((match): match is JackpotMatch => Boolean(match)),
    }
  })

  return {
    displayName: profileResult.data?.display_name ?? '',
    username: profileResult.data?.username ?? '',
    referralCode: profileResult.data?.referral_code ?? '',
    smsOptOut: profileResult.data?.sms_opt_out === true,
    balance: Number(walletResult.data?.balance_tzs ?? 0),
    deposits: depositsResult.data ?? [],
    withdrawals: withdrawalsResult.data ?? [],
    bets: (betsResult.data ?? []).filter((bet) => !(hiddenBetsResult.data ?? []).some((hidden) => hidden.bet_id === bet.id)).slice(0, 10),
    transactions: transactionsResult.data ?? [],
    jackpotEntries: jackpotEntries,
  }
}
