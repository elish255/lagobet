import { NextResponse } from 'next/server'
import { loadMatchFeed } from '@/lib/server/home-data'
import { withRequestDeadline } from '@/lib/request-deadline'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    // Public fixture data only: never return membership, wallet or slip metadata.
    const feed = await withRequestDeadline(
      (signal) => loadMatchFeed(null, signal), 15_000, null,
    )
    if (!feed) return NextResponse.json({ error: 'Mechi hazipatikani kwa sasa.' }, { status: 503 })
    const { events, feedStatuses } = feed
    if (events.length === 0 && Object.values(feedStatuses).every((status) => status === 'unavailable' || status === 'missing_key')) {
      return NextResponse.json({ error: 'Huduma ya mechi haipatikani kwa sasa.' }, { status: 503 })
    }
    return NextResponse.json({ events, feedStatuses }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'Mechi hazipatikani kwa sasa.' }, { status: 503 })
  }
}
