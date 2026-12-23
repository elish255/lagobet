import { Suspense } from 'react'
import { cookies } from 'next/headers'
import IntroSplash from '@/components/home/intro-splash'
import LagobetApp, { MatchFeedFallback } from '@/components/lagobet-app'
import { INTRO_COOKIE } from '@/lib/intro'
import { loadMatchFeed, loadWalletBalance } from '@/lib/server/home-data'
import { createClient } from '@/lib/supabase/server'
import { DEFAULT_SUPABASE_REQUEST_DEADLINE_MS } from '@/lib/supabase/deadline-fetch'

async function getHomeAuthData() {
  const supabase = await createClient({ requestDeadlineMs: DEFAULT_SUPABASE_REQUEST_DEADLINE_MS })
  const { data } = await supabase.auth.getUser()
  return data
}

type HomeAuthData = Awaited<ReturnType<typeof getHomeAuthData>>

export default function Home() {
  const authDataPromise = getHomeAuthData()
  const cookieStorePromise = cookies()
  const userIdPromise = authDataPromise.then(({ user }) => user?.id ?? null)
  const feed = loadMatchFeed(userIdPromise)
  const walletBalance = userIdPromise.then(loadWalletBalance)

  return (
    <Suspense fallback={<MatchFeedFallback />}>
      <HomeContent
        authDataPromise={authDataPromise}
        cookieStorePromise={cookieStorePromise}
        feed={feed}
        walletBalance={walletBalance}
      />
    </Suspense>
  )
}

async function HomeContent({
  authDataPromise,
  cookieStorePromise,
  feed,
  walletBalance,
}: {
  authDataPromise: Promise<HomeAuthData>
  cookieStorePromise: ReturnType<typeof cookies>
  feed: ReturnType<typeof loadMatchFeed>
  walletBalance: ReturnType<typeof loadWalletBalance>
}) {
  const [{ user }, cookieStore] = await Promise.all([authDataPromise, cookieStorePromise])

  return (
    <>
      {!cookieStore.has(INTRO_COOKIE) && <IntroSplash signedIn={Boolean(user)} />}
      <LagobetApp
        feed={feed}
        walletBalance={walletBalance}
        user={user ? { id: user.id, phone: user.phone ?? '' } : null}
      />
    </>
  )
}
