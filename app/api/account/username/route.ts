import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSameOriginJsonRequest } from '@/lib/server/request'

export async function PATCH(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 })

  let body: { username?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Username si sahihi.' }, { status: 400 })
  }
  const username = String(body.username ?? '').trim().toLowerCase()
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return NextResponse.json({ error: 'Tumia herufi ndogo, namba au underscore (herufi 3–20).' }, { status: 400 })

  const { data, error } = await supabase.rpc('lagobet_set_username', { p_username: username })
  if (error) {
    if (error.message.toLowerCase().includes('already in use')) return NextResponse.json({ error: 'Username hiyo tayari inatumika.' }, { status: 409 })
    return NextResponse.json({ error: 'Username haikusasishwa.' }, { status: 400 })
  }
  return NextResponse.json({ username: data })
}
