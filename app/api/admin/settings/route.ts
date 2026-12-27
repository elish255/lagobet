import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest, isSameOriginRequest } from '@/lib/server/request'
import { SOUNDS_BUCKET, getAviatorSounds, saveSetting } from '@/lib/server/settings'
import { BET_MAX_STAKE, BET_MIN_CEILING, BET_MIN_FLOOR, DEPOSIT_LIMIT_CEILING, DEPOSIT_LIMIT_FLOOR, SOUND_KINDS, type SoundKind } from '@/lib/settings'

const AUDIO_TYPES: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/aac': 'aac',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
}
const MAX_SOUND_BYTES = 3 * 1024 * 1024

async function authorized() {
  const context = await getAdminContext()
  if (context.error) return { response: NextResponse.json({ error: 'Huduma ya admin haipatikani.' }, { status: 503 }) }
  if (!context.user || !context.admin) return { response: NextResponse.json({ error: 'Ingia kwanza.' }, { status: 401 }) }
  if (!context.isAdmin) return { response: NextResponse.json({ error: 'Huna ruhusa ya kufanya hatua hii.' }, { status: 403 }) }
  return { context }
}

const isSoundKind = (value: unknown): value is SoundKind => SOUND_KINDS.includes(value as SoundKind)

export async function PATCH(request: NextRequest) {
  if (!isSameOriginJsonRequest(request)) return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  const access = await authorized()
  if ('response' in access) return access.response
  const { user, admin } = access.context

  let body: { depositMin?: unknown; depositMax?: unknown; depositProvider?: unknown; resetSound?: unknown; betMin?: unknown; withdrawalStages?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
  }

  if (body.depositProvider !== undefined) {
    if (body.depositProvider !== 'noripesa' && body.depositProvider !== 'splashpay' && body.depositProvider !== 'settlopay') {
      return NextResponse.json({ error: 'Chagua Noripesa, SplashPay au SettloPay.' }, { status: 400 })
    }
    const { error } = await saveSetting(admin, 'deposit_provider', body.depositProvider, user.id)
    if (error) return NextResponse.json({ error: 'Provider ya deposit haijahifadhiwa.' }, { status: 500 })
    await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'deposit_provider_updated', details: { provider: body.depositProvider } })
    return NextResponse.json({ updated: true, deposit_provider: body.depositProvider })
  }

  if (body.withdrawalStages !== undefined) {
    const input = body.withdrawalStages as Record<string, unknown> | null
    const stages: Record<string, { label: string; amount_tzs: number }> = {}
    for (const key of ['premium', 'vip', 'tax']) {
      const item = input && typeof input[key] === 'object' && input[key] !== null ? input[key] as Record<string, unknown> : null
      const label = typeof item?.label === 'string' ? item.label.trim() : ''
      const amount = Number(item?.amount_tzs)
      if (!label || label.length > 32 || !Number.isSafeInteger(amount) || amount < 0 || amount > 50_000_000) {
        return NextResponse.json({ error: 'Weka jina na kiasi sahihi kwa PREMIUM, VIP na TAX. Kiasi kinaweza kuwa 0 hadi TZS 50,000,000.' }, { status: 400 })
      }
      stages[key] = { label, amount_tzs: amount }
    }
    const { error } = await saveSetting(admin, 'withdrawal_stages', stages, user.id)
    if (error) return NextResponse.json({ error: 'Viwango vya Withdrawal havikuhifadhiwa.' }, { status: 500 })
    await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'withdrawal_stage_display_updated', details: stages })
    return NextResponse.json({ updated: true, withdrawal_stages: stages })
  }

  if (body.betMin !== undefined) {
    const betMin = Number(body.betMin)
    if (!Number.isSafeInteger(betMin) || betMin < BET_MIN_FLOOR || betMin > BET_MIN_CEILING) {
      return NextResponse.json({ error: `Dau la chini lazima liwe kati ya TZS ${BET_MIN_FLOOR.toLocaleString('en-US')} na TZS ${BET_MIN_CEILING.toLocaleString('en-US')}.` }, { status: 400 })
    }
    const { error } = await saveSetting(admin, 'bet_limits', { min_tzs: betMin }, user.id)
    if (error) return NextResponse.json({ error: 'Dau la chini halikuhifadhiwa.' }, { status: 500 })
    await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'bet_min_stake_updated', details: { min_tzs: betMin } })
    return NextResponse.json({ updated: true, bets: { min_tzs: betMin, max_tzs: BET_MAX_STAKE } })
  }

  if (body.resetSound !== undefined) {
    if (!isSoundKind(body.resetSound)) return NextResponse.json({ error: 'Chagua mlio sahihi.' }, { status: 400 })
    const kind = body.resetSound
    const sounds = await getAviatorSounds(admin)
    const oldPath = sounds[`${kind}_path`]
    const { error } = await saveSetting(admin, 'aviator_sounds', { ...sounds, [`${kind}_url`]: null, [`${kind}_path`]: null }, user.id)
    if (error) return NextResponse.json({ error: 'Mlio haukurejeshwa.' }, { status: 500 })
    if (oldPath) await admin.storage.from(SOUNDS_BUCKET).remove([oldPath])
    await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'aviator_sound_reset', details: { kind } })
    return NextResponse.json({ updated: true })
  }

  const min = Number(body.depositMin)
  const max = Number(body.depositMax)
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < DEPOSIT_LIMIT_FLOOR || max > DEPOSIT_LIMIT_CEILING || min > max) {
    return NextResponse.json({ error: `Kiwango cha chini lazima kiwe angalau TZS ${DEPOSIT_LIMIT_FLOOR.toLocaleString('en-US')}, cha juu kisizidi TZS ${DEPOSIT_LIMIT_CEILING.toLocaleString('en-US')}, na cha chini kisizidi cha juu.` }, { status: 400 })
  }
  const { error } = await saveSetting(admin, 'deposit_limits', { min_tzs: min, max_tzs: max }, user.id)
  if (error) return NextResponse.json({ error: 'Viwango havikuhifadhiwa.' }, { status: 500 })
  await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'deposit_limits_updated', details: { min_tzs: min, max_tzs: max } })
  return NextResponse.json({ updated: true, deposit: { min_tzs: min, max_tzs: max } })
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request) || !request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data')) {
    return NextResponse.json({ error: 'Ombi batili.' }, { status: 403 })
  }
  const access = await authorized()
  if ('response' in access) return access.response
  const { user, admin } = access.context

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Faili halikupokelewa.' }, { status: 400 })
  }
  const kind = form.get('kind')
  const file = form.get('file')
  if (!isSoundKind(kind)) return NextResponse.json({ error: 'Chagua aina ya mlio (kuruka au kuanguka).' }, { status: 400 })
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Chagua faili la sauti.' }, { status: 400 })
  const extension = AUDIO_TYPES[file.type]
  if (!extension) return NextResponse.json({ error: 'Tumia faili la sauti (MP3, WAV, OGG, M4A, AAC au WEBM).' }, { status: 400 })
  if (file.size > MAX_SOUND_BYTES) return NextResponse.json({ error: 'Faili lisizidi MB 3.' }, { status: 400 })

  const path = `${kind}/${Date.now()}-${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await admin.storage.from(SOUNDS_BUCKET).upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' })
  if (uploadError) return NextResponse.json({ error: 'Faili halikupakiwa.' }, { status: 500 })
  const { data: { publicUrl } } = admin.storage.from(SOUNDS_BUCKET).getPublicUrl(path)

  const sounds = await getAviatorSounds(admin)
  const oldPath = sounds[`${kind}_path`]
  const { error } = await saveSetting(admin, 'aviator_sounds', { ...sounds, [`${kind}_url`]: publicUrl, [`${kind}_path`]: path }, user.id)
  if (error) {
    await admin.storage.from(SOUNDS_BUCKET).remove([path])
    return NextResponse.json({ error: 'Mlio haukuhifadhiwa.' }, { status: 500 })
  }
  if (oldPath) await admin.storage.from(SOUNDS_BUCKET).remove([oldPath])
  await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'aviator_sound_uploaded', details: { kind, name: file.name.slice(0, 120) } })
  return NextResponse.json({ updated: true, url: publicUrl }, { status: 201 })
}
