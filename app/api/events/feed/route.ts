import { NextResponse } from 'next/server'
import { loadPublicMatchFeed } from '@/lib/server/home-data'
import { withRequestDeadline } from '@/lib/request-deadline'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    // Public fixture data only: never return membership, wallet or slip metadata.
    const feed = await withRequestDeadline(
      loadPublicMatchFeed, 15_000, null,
    )
    if (!feed) return NextResponse.json({ error: 'Mechi hazipatikani kwa sasa.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    const { events, feedStatuses } = feed
    if (events.length === 0 && Object.values(feedStatuses).every((status) => status === 'unavailable' || status === 'missing_key')) {
      return NextResponse.json({ error: 'Huduma ya mechi haipatikani kwa sasa.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
    return NextResponse.json({ events, feedStatuses }, {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=60, stale-if-error=300' },
    })
  } catch {
    return NextResponse.json({ error: 'Mechi hazipatikani kwa sasa.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
