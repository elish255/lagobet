import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { getAdminContext } from '@/lib/server/admin'
import { FOOTBALL_FEED_CACHE_TAG } from '@/lib/server/apifootball-com'
import { isSameOriginRequest } from '@/lib/server/request'

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })

  const { user, isAdmin, error } = await getAdminContext()
  if (error) return NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 })

  revalidateTag(FOOTBALL_FEED_CACHE_TAG, 'max')
  return NextResponse.json({ ok: true })
}
