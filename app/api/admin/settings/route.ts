import { NextRequest, NextResponse } from 'next/server'
import { getAdminContext } from '@/lib/server/admin'
import { isSameOriginJsonRequest, isSameOriginRequest } from '@/lib/server/request'
import { SOUNDS_BUCKET, getAviatorSounds, saveSetting } from '@/lib/server/settings'
import { BET_MAX_STAKE, BET_MIN_CEILING, BET_MIN_FLOOR, DEPOSIT_LIMIT_CEILING, DEPOSIT_LIMIT_FLOOR, WITHDRAWAL_LIMIT_CEILING, SOUND_KINDS, type SoundKind } from '@/lib/settings'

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

  let body: { depositMin?: unknown; depositMax?: unknown; withdrawalMin?: unknown; withdrawalMax?: unknown; withdrawalTiers?: unknown; resetSound?: unknown; betMin?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Taarifa si sahihi.' }, { status: 400 })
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

  if (body.withdrawalMin !== undefined || body.withdrawalMax !== undefined || body.withdrawalTiers !== undefined) {
    const min = Number(body.withdrawalMin)
    const max = Number(body.withdrawalMax)
    const rawTiers = body.withdrawalTiers
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 1 || max < min || max > WITHDRAWAL_LIMIT_CEILING || !Array.isArray(rawTiers) || rawTiers.length < 1 || rawTiers.length > 20) {
      return NextResponse.json({ error: 'Weka kiwango cha chini/juu sahihi na angalau kiwango kimoja.' }, { status: 400 })
    }
    const tiers: { name: string; amount_tzs: number }[] = []
    for (const item of rawTiers) {
      if (!item || typeof item !== 'object') return NextResponse.json({ error: 'Kiwango si sahihi.' }, { status: 400 })
      const name = String((item as { name?: unknown }).name ?? '').trim()
      const amount = Number((item as { amount_tzs?: unknown }).amount_tzs)
      if (!name || name.length > 40 || !Number.isSafeInteger(amount) || amount < min || amount > max || tiers.some((tier) => tier.amount_tzs === amount)) {
        return NextResponse.json({ error: 'Kila kiwango kiwe na jina, kiasi kisichojirudia na kiwe ndani ya kiwango cha chini/juu.' }, { status: 400 })
      }
      tiers.push({ name, amount_tzs: amount })
    }
    const value = { min_tzs: min, max_tzs: max, tiers }
    const { error } = await saveSetting(admin, 'withdrawal_settings', value, user.id)
    if (error) return NextResponse.json({ error: 'Mipangilio ya Withdrawal haikuhifadhiwa.' }, { status: 500 })
    await admin.from('lagobet_admin_audit_log').insert({ admin_id: user.id, action: 'withdrawal_settings_updated', details: value })
    return NextResponse.json({ updated: true, withdrawal: value })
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
