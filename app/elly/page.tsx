import AuthForm from '@/components/auth-form'
import AdminDashboard, { type AdminAuditRow, type AdminDeposit, type AdminMarketEvent, type AdminPromo, type AdminUser, type AdminWithdrawal } from '@/components/admin-dashboard'
import { AdminAccessDenied, AdminBootstrapForm } from '@/components/admin-access'
import { getAdminContext } from '@/lib/server/admin'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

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
  const [authUsersResult, profilesResult, walletsResult, depositsResult, withdrawalsResult, promosResult, auditResult, marketEventsResult] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 100 }),
    admin.from('lagobet_profiles').select('user_id, username, display_name, phone'),
    admin.from('lagobet_wallets').select('user_id, balance_tzs'),
    admin.from('lagobet_deposits').select('id, user_id, amount_tzs, status, created_at, provider_reference').order('created_at', { ascending: false }).limit(100),
    admin.from('lagobet_withdrawals').select('id, user_id, amount_tzs, status, created_at, phone, provider, recipient_name, provider_reference').order('created_at', { ascending: false }).limit(100),
    admin.from('lagobet_promo_codes').select('code, active, created_at').order('created_at', { ascending: false }),
    admin.from('lagobet_admin_audit_log').select('id, action, target_user_id, details, created_at').order('created_at', { ascending: false }).limit(30),
    admin.from('lagobet_events').select('id, competition, home_team, away_team, starts_at, status, odds_markets, disabled_market_ids').eq('is_active', true).eq('is_demo', false).eq('status', 'open').gt('starts_at', now).order('starts_at', { ascending: true }).limit(100),
  ])

  if (authUsersResult.error || profilesResult.error || walletsResult.error || depositsResult.error || withdrawalsResult.error || promosResult.error || auditResult.error || marketEventsResult.error) {
    return <main className="flex min-h-screen items-center justify-center px-4"><p className="max-w-md rounded-xl border border-border bg-card p-6 text-sm leading-relaxed">Taarifa za admin hazikuweza kupakiwa. Hakiki mipangilio ya Supabase kisha jaribu tena.</p></main>
  }

  const profiles = new Map((profilesResult.data ?? []).map((profile) => [profile.user_id, profile]))
  const wallets = new Map((walletsResult.data ?? []).map((wallet) => [wallet.user_id, wallet]))
  const users: AdminUser[] = authUsersResult.data.users.map((authUser) => {
    const profile = profiles.get(authUser.id)
    return {
      id: authUser.id,
      phone: authUser.phone ?? profile?.phone ?? '',
      username: profile?.username ?? '',
      displayName: profile?.display_name ?? 'Mchezaji',
      createdAt: authUser.created_at,
      balance: Number(wallets.get(authUser.id)?.balance_tzs ?? 0),
      bannedUntil: authUser.banned_until ?? null,
    }
  })
  const deposits: AdminDeposit[] = (depositsResult.data ?? []).map((row) => ({ ...row, amount_tzs: Number(row.amount_tzs) }))
  const withdrawals: AdminWithdrawal[] = (withdrawalsResult.data ?? []).map((row) => ({ ...row, amount_tzs: Number(row.amount_tzs) }))
  const promos: AdminPromo[] = promosResult.data ?? []
  const audit: AdminAuditRow[] = auditResult.data ?? []
  const marketEvents: AdminMarketEvent[] = (marketEventsResult.data ?? []).map((event) => ({
    ...event,
    odds_markets: Array.isArray(event.odds_markets) ? event.odds_markets : [],
    disabled_market_ids: Array.isArray(event.disabled_market_ids) ? event.disabled_market_ids : [],
  }))

  return <AdminDashboard adminPhone={context.user.phone ?? ''} users={users} deposits={deposits} withdrawals={withdrawals} promos={promos} audit={audit} marketEvents={marketEvents} />
}
