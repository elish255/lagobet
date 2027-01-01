import AuthForm from '@/components/auth-form'
import AdminDashboard, { type AdminAuditRow, type AdminAviatorBet, type AdminAviatorRound, type AdminDeposit, type AdminMarketEvent, type AdminPromo, type AdminUser, type AdminWalletTransaction, type AdminWithdrawal, type AdminWithdrawalFee } from '@/components/admin-dashboard'
import { AdminAccessDenied, AdminBootstrapForm } from '@/components/admin-access'
import { getAdminContext } from '@/lib/server/admin'
import { createAdminClient } from '@/lib/supabase/admin'
import type { User as SupabaseUser } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

async function listAllAuthUsers(admin: ReturnType<typeof createAdminClient>) {
  const users: SupabaseUser[] = []
  const perPage = 100

  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
    if (error) return { users: [], error }
    users.push(...data.users)
    if (data.users.length < perPage) return { users, error: null }
  }
}

async function listAllRows<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = []
  const pageSize = 500

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1)
    if (error) return { data: null, error }
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return { data: rows, error: null }
  }
}

export default async function EllyAdminPage() {
  const context = await getAdminContext()
  const admin = context.admin ?? createAdminClient()
  const { data: firstAdmin, error: adminLookupError } = await admin.from('lagobet_admins').select('user_id').limit(1).maybeSingle()

  if (adminLookupError || context.error) {
    return <main className="flex min-h-screen items-center justify-center px-4"><p className="max-w-md rounded-xl border border-border bg-card p-6 text-sm leading-relaxed">Panel ya admin haipatikani kwa sasa. Jaribu tena baadaye.</p></main>
  }

  if (!firstAdmin) {
    return context.user ? <AdminAccessDenied /> : <AdminBootstrapForm />
  }
  if (!context.user) return <AuthForm initialMode="login" allowSignup={false} nextPath="/elly" heading="Ingia admin" />
  if (!context.isAdmin) return <AdminAccessDenied />

  const now = new Date().toISOString()
  const [authUsersResult, profilesResult, walletsResult, depositsResult, withdrawalsResult, withdrawalFeesResult, walletTransactionsResult, promosResult, auditResult, marketEventsResult, aviatorRoundsResult, aviatorBetsResult, deletedUsersResult] = await Promise.all([
    listAllAuthUsers(admin),
    listAllRows((from, to) => admin.from('lagobet_profiles').select('user_id, username, display_name, phone').order('user_id').range(from, to)),
    listAllRows((from, to) => admin.from('lagobet_wallets').select('user_id, balance_tzs').order('user_id').range(from, to)),
    listAllRows((from, to) => admin.from('lagobet_deposits').select('id, user_id, amount_tzs, status, created_at, provider_reference').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to)),
    listAllRows((from, to) => admin.from('lagobet_withdrawals').select('id, user_id, amount_tzs, status, created_at, phone, provider, recipient_name, provider_reference').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to)),
    listAllRows((from, to) => admin.from('lagobet_withdrawal_fee_payments').select('id, user_id, amount_tzs, phone, provider, provider_reference, provider_status, status, created_at, withdrawal_amount_tzs, withdrawal_phone, withdrawal_provider, recipient_name, withdrawal_id, paid_at').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to)),
    listAllRows((from, to) => admin.from('lagobet_wallet_transactions').select('id, user_id, kind, delta_tzs, balance_after_tzs, reference_id, created_at').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to)),
    admin.from('lagobet_promo_codes').select('code, active, created_at').order('created_at', { ascending: false }),
    admin.from('lagobet_admin_audit_log').select('id, action, target_user_id, details, created_at').order('created_at', { ascending: false }).limit(30),
    admin.from('lagobet_events').select('id, competition, home_team, away_team, starts_at, status, planned_home_score, planned_away_score, planned_halftime_home_score, planned_halftime_away_score, odds_markets, disabled_market_ids').eq('is_active', true).eq('is_demo', false).eq('status', 'open').gt('starts_at', now).order('starts_at', { ascending: true }).limit(100),
    admin.from('lagobet_aviator_rounds').select('id, crash_point, seed_hash, starts_at, crashes_at, settled').order('id', { ascending: false }).limit(50),
    admin.from('lagobet_aviator_bets').select('id, round_id, user_id, slot, stake_tzs, auto_cashout, status, cashout_multiplier, payout_tzs, created_at').order('created_at', { ascending: false }).limit(100),
    listAllRows((from, to) => admin.from('lagobet_deleted_users').select('user_id').order('user_id').range(from, to)),
  ])

  if (authUsersResult.error || profilesResult.error || walletsResult.error || depositsResult.error || withdrawalsResult.error || withdrawalFeesResult.error || walletTransactionsResult.error || promosResult.error || auditResult.error || marketEventsResult.error || aviatorRoundsResult.error || aviatorBetsResult.error || deletedUsersResult.error) {
    return <main className="flex min-h-screen items-center justify-center px-4"><p className="max-w-md rounded-xl border border-border bg-card p-6 text-sm leading-relaxed">Taarifa za admin hazikuweza kupakiwa. Hakiki mipangilio ya Supabase kisha jaribu tena.</p></main>
  }

  const profiles = new Map((profilesResult.data ?? []).map((profile) => [profile.user_id, profile]))
  const wallets = new Map((walletsResult.data ?? []).map((wallet) => [wallet.user_id, wallet]))
  const hiddenUserIds = new Set((deletedUsersResult.data ?? []).map((row) => row.user_id))
  const users: AdminUser[] = authUsersResult.users.filter((authUser) => !hiddenUserIds.has(authUser.id)).map((authUser) => {
    const profile = profiles.get(authUser.id)
    return {
      id: authUser.id,
      phone: authUser.phone ?? profile?.phone ?? '',
      username: profile?.username ?? '',
      displayName: profile?.display_name ?? 'Mchezaji',
      createdAt: authUser.created_at,
      lastSignInAt: authUser.last_sign_in_at ?? null,
      balance: Number(wallets.get(authUser.id)?.balance_tzs ?? 0),
      bannedUntil: authUser.banned_until ?? null,
    }
  })
  const deposits: AdminDeposit[] = (depositsResult.data ?? []).map((row) => ({ ...row, amount_tzs: Number(row.amount_tzs) }))
  const withdrawals: AdminWithdrawal[] = (withdrawalsResult.data ?? []).map((row) => ({ ...row, amount_tzs: Number(row.amount_tzs) }))
  const withdrawalFees: AdminWithdrawalFee[] = (withdrawalFeesResult.data ?? []).map((row) => ({ ...row, amount_tzs: Number(row.amount_tzs), withdrawal_amount_tzs: row.withdrawal_amount_tzs === null ? null : Number(row.withdrawal_amount_tzs) }))
  const walletTransactions: AdminWalletTransaction[] = (walletTransactionsResult.data ?? []).map((row) => ({ ...row, delta_tzs: Number(row.delta_tzs), balance_after_tzs: Number(row.balance_after_tzs) }))
  const promos: AdminPromo[] = promosResult.data ?? []
  const audit: AdminAuditRow[] = auditResult.data ?? []
  const marketEvents: AdminMarketEvent[] = (marketEventsResult.data ?? []).map((event) => ({
    ...event,
    odds_markets: Array.isArray(event.odds_markets) ? event.odds_markets : [],
    disabled_market_ids: Array.isArray(event.disabled_market_ids) ? event.disabled_market_ids : [],
  }))

  const aviatorRounds: AdminAviatorRound[] = (aviatorRoundsResult.data ?? []).map((round) => ({ ...round, crash_point: Number(round.crash_point) }))
  const aviatorBets: AdminAviatorBet[] = (aviatorBetsResult.data ?? []).map((bet) => ({
    ...bet,
    player: profiles.get(bet.user_id)?.username || 'mchezaji',
    stake_tzs: Number(bet.stake_tzs),
    auto_cashout: bet.auto_cashout === null ? null : Number(bet.auto_cashout),
    cashout_multiplier: bet.cashout_multiplier === null ? null : Number(bet.cashout_multiplier),
    payout_tzs: bet.payout_tzs === null ? null : Number(bet.payout_tzs),
  }))

  return <AdminDashboard adminPhone={context.user.phone ?? ''} users={users} deposits={deposits} withdrawals={withdrawals} withdrawalFees={withdrawalFees} walletTransactions={walletTransactions} promos={promos} audit={audit} marketEvents={marketEvents} aviatorRounds={aviatorRounds} aviatorBets={aviatorBets} />
}
