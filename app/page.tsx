import { Suspense } from 'react'
import LagobetApp, { MatchFeedFallback } from '@/components/lagobet-app'
import { EMPTY_HOME_FEED, loadMatchFeed, loadWalletBalance } from '@/lib/server/home-data'
import { getPageUser } from '@/lib/server/page-user'
import { withRequestDeadline } from '@/lib/request-deadline'

export default function Home() {
  const userPromise = getPageUser()
  const userIdPromise = userPromise.then((user) => user?.id ?? null)
  const feed = withRequestDeadline(
    (signal) => loadMatchFeed(userIdPromise, signal), 2_000, EMPTY_HOME_FEED,
  )
  const walletBalance = userIdPromise.then((userId) => withRequestDeadline(
    (signal) => loadWalletBalance(userId, signal), 1_500, null,
  ))

  return (
    <Suspense fallback={<MatchFeedFallback />}>
      <HomeContent
        userPromise={userPromise}
        feed={feed}
        walletBalance={walletBalance}
      />
    </Suspense>
  )
}

async function HomeContent({
  userPromise,
  feed,
  walletBalance,
}: {
  userPromise: ReturnType<typeof getPageUser>
  feed: ReturnType<typeof loadMatchFeed>
  walletBalance: ReturnType<typeof loadWalletBalance>
}) {
  const user = await userPromise

  return (
    <>
      <LagobetApp
        feed={feed}
        walletBalance={walletBalance}
        user={user ? { id: user.id, phone: user.phone ?? '' } : null}
      />
    </>
  )
}
