import type { Metadata } from 'next'
import AviatorGame from '@/components/aviator-game'
import { getPageUser } from '@/lib/server/page-user'

export const metadata: Metadata = {
  title: 'Aviator | Lagobet',
  description: 'Cheza Aviator kwa pesa halisi kutoka pochi yako ya Lagobet. Toa kabla ndege haijaondoka.',
}

export default async function AviatorPage() {
  const user = await getPageUser()

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-3 py-4 sm:px-4">
      <AviatorGame signedIn={Boolean(user)} />
    </main>
  )
}
