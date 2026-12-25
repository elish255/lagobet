import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import AccountDashboard from '@/components/account-dashboard'
import { AdminAccessDenied } from '@/components/admin-access'
import { getAdminContext } from '@/lib/server/admin'
import { loadAccountView } from '@/lib/server/account-view'

export const dynamic = 'force-dynamic'

export default async function AdminAccountView({ params }: { params: Promise<{ userId: string }> }) {
  // Authenticate and authorize before looking up any target account data.
  const context = await getAdminContext()
  if (context.error) throw new Error('Imeshindikana kuthibitisha ruhusa za admin.')
  if (!context.user) redirect('/elly')
  if (!context.isAdmin || !context.admin) return <AdminAccessDenied />
  const { userId } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) notFound()

  const admin = context.admin
  const [{ data: auth, error }, deleted] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from('lagobet_deleted_users').select('user_id').eq('user_id', userId).maybeSingle(),
  ])
  if (deleted.error) throw new Error('Imeshindikana kuhakiki akaunti.')
  if (error) {
    if (error.status === 404) notFound()
    throw new Error('Taarifa za mtumiaji hazipatikani kwa sasa.')
  }
  if (!auth.user || deleted.data) notFound()
  const account = await loadAccountView(admin, admin, userId)
  const lastLogin = auth.user.last_sign_in_at
  return <>
    <aside className="mx-auto max-w-6xl rounded-xl border border-primary bg-card p-4" aria-label="Admin read-only view">
      <h1 className="text-lg font-black">Mwonekano wa user — kusoma tu</h1>
      <p>Hakuna session ya user iliyofunguliwa. Bet, cash out, deposit, kutoa fedha na mabadiliko yamezuiwa kwenye mwonekano huu.</p>
      <p className="mt-2 text-sm">Login ya mwisho: {lastLogin ? new Date(lastLogin).toLocaleString('sw-TZ', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'medium', timeStyle: 'medium' }) : 'Hakuna login iliyorekodiwa'} (saa Tanzania)</p>
      <p className="text-sm">Huu ni muhtasari wa taarifa zilizopo sasa, si uthibitisho kwamba user yuko online.</p>
      <Link href="/elly" className="mt-3 inline-block font-bold underline">Rudi admin</Link>
    </aside>
    <AccountDashboard {...account} phone={auth.user.phone ?? ''} fullName={typeof auth.user.user_metadata.full_name === 'string' ? auth.user.user_metadata.full_name : ''} readOnly />
  </>
}
