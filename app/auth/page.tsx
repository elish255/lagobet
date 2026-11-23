import AuthForm from '@/components/auth-form'

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string }>
}) {
  const params = await searchParams
  const nextPath = params.next?.startsWith('/') && !params.next.startsWith('//') ? params.next : '/account'
  return <AuthForm initialMode={params.mode === 'signup' ? 'signup' : 'login'} nextPath={nextPath} />
}
