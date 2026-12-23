import { Suspense } from 'react'
import { cookies } from 'next/headers'
import IntroSplash from '@/components/home/intro-splash'
import LagobetApp, { MatchFeedFallback } from '@/components/lagobet-app'
import { INTRO_COOKIE } from '@/lib/intro'
import { EMPTY_HOME_FEED, loadMatchFeed, loadWalletBalance } from '@/lib/server/home-data'
import { createClient } from '@/lib/supabase/server'
import { withRequestDeadline } from '@/lib/request-deadline'

async function getHomeAuthData() {
  return withRequestDeadline(async (signal) => {
    const supabase = await createClient({ signal })
    const { data } = await supabase.auth.getUser()
    return data
  }, 3_000, { user: null })
}

type HomeAuthData = Awaited<ReturnType<typeof getHomeAuthData>>

export default function Home() {
  const authDataPromise = getHomeAuthData()
  const cookieStorePromise = cookies()
  const userIdPromise = authDataPromise.then(({ user }) => user?.id ?? null)
  const feed = withRequestDeadline(
    (signal) => loadMatchFeed(userIdPromise, signal), 5_000, EMPTY_HOME_FEED,
  )
  const walletBalance = userIdPromise.then((userId) => withRequestDeadline(
    (signal) => loadWalletBalance(userId, signal), 2_000, null,
  ))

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
