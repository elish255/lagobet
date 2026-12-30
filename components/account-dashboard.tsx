'use client'

import Link from 'next/link'
import { FormEvent, useCallback, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import useSWR from 'swr'
import { formatDate, formatMoney } from '@/lib/wallet'
import { DEFAULT_DEPOSIT_LIMITS, fetchPublicSettings, type PublicSettings } from '@/lib/settings'
import type { JackpotEntrySummary } from '@/lib/jackpot'
import WalletTransactions from '@/components/wallet-transactions'
import MyBetsSheet from '@/components/my-bets-sheet'
import WithdrawalConfirmationDialog from '@/components/withdrawal-confirmation-dialog'
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, Eye, EyeOff, History, LogOut, ReceiptText, Settings, ShieldCheck, Trash2 } from 'lucide-react'

const providers = ['Tigo', 'Airtel', 'Halopesa', 'Azampesa', 'Mpesa'] as const
const fullNamePattern = /^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}'’.-]*)+$/u

type Deposit = { id: string; amount_tzs: number | string; status: string; created_at: string; provider_reference: string | null }
type Withdrawal = { id: string; amount_tzs: number | string; status: string; created_at: string; provider_reference: string | null }
type Bet = { id: string; stake_tzs: number | string; total_odds: number | string; possible_payout_tzs: number | string; status: string; created_at: string; cashed_out_at: string | null; cashout_tzs: number | string | null }
type Transaction = { id: string; kind: string; delta_tzs: number | string; balance_after_tzs: number | string; created_at: string }
type WithdrawalFeePayment = {
  id: string
  amount_tzs: number | string
  phone: string
  provider: string
  provider_reference: string
  status: string
  created_at: string
  withdrawal_amount_tzs: number | string | null
  withdrawal_phone: string | null
  withdrawal_provider: string | null
  recipient_name: string | null
  withdrawal_id: string | null
}
type PaidWithdrawal = { id: string; amount_tzs: number | string; phone: string; provider: string; recipient_name: string; status: string; provider_reference: string | null; created_at: string }
async function accountFetcher<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Taarifa za akaunti hazipatikani.')
  return result as T
}
type Props = {
  readOnly?: boolean
  phone: string
  fullName: string
  displayName: string
  username: string
  referralCode: string
  smsOptOut?: boolean
  balance: number
  deposits: Deposit[]
  withdrawals: Withdrawal[]
  bets: Bet[]
  transactions: Transaction[]
  jackpotEntries: JackpotEntrySummary[]
}

const betTabs = [
  { value: 'open', label: 'Open', emptyMessage: 'Huna dau zilizo wazi kwa sasa.' },
  { value: 'settled', label: 'Settled', emptyMessage: 'Bado hakuna dau zilizomalizika.' },
  { value: 'jackpot', label: 'Jackpot', emptyMessage: 'Hakuna jackpot kwa sasa.' },
] as const
type BetTab = (typeof betTabs)[number]['value']

const betStatusLabels: Record<string, string> = { placed: 'Inasubiri', won: 'Umeshinda', lost: 'Umepoteza', void: 'Imefutwa' }
const jackpotStatusLabels: Record<JackpotEntrySummary['status'], string> = { pending: 'Inasubiri', won: 'Umeshinda', lost: 'Umepoteza', refunded: 'Imerejeshwa' }

function isOpenBet(bet: Bet) {
  return bet.status === 'placed' && !bet.cashed_out_at
}

function hasStoredWithdrawalDetails(payment: WithdrawalFeePayment) {
  return payment.withdrawal_amount_tzs !== null && Boolean(payment.withdrawal_phone && payment.withdrawal_provider && payment.recipient_name)
}

export default function AccountDashboard({ phone, fullName, displayName, username, referralCode, smsOptOut = false, balance, deposits, withdrawals, bets, transactions, jackpotEntries, readOnly = false }: Props) {
  const [smsOptedOut, setSmsOptedOut] = useState(smsOptOut)
  const [savingSmsPreference, setSavingSmsPreference] = useState(false)
  const [smsPreferenceMessage, setSmsPreferenceMessage] = useState('')
  const [betTab, setBetTab] = useState<BetTab>('open')
  const [selectedBetId, setSelectedBetId] = useState<string | null>(null)
  const [selectedHistoryBetIds, setSelectedHistoryBetIds] = useState<string[]>([])
  const [removingHistoryBets, setRemovingHistoryBets] = useState(false)
  const [betHistoryMessage, setBetHistoryMessage] = useState('')
  const closeBetSheet = useCallback(() => setSelectedBetId(null), [])
  const [openJackpotId, setOpenJackpotId] = useState<string | null>(null)
  const visibleBets = betTab === 'jackpot' ? [] : bets.filter((bet) => (betTab === 'open' ? isOpenBet(bet) : !isOpenBet(bet)))
  const [amount, setAmount] = useState('50000')
  const [depositPhone, setDepositPhone] = useState('')
  const [provider, setProvider] = useState<(typeof providers)[number]>('Mpesa')
  const [paymentId, setPaymentId] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('200000')
  const [withdrawPhone, setWithdrawPhone] = useState('')
  const [recipientName, setRecipientName] = useState(fullName)
  const [withdrawProvider, setWithdrawProvider] = useState<(typeof providers)[number]>('Mpesa')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [withdrawMessage, setWithdrawMessage] = useState('')
  const [withdrawalStep, setWithdrawalStep] = useState<'details' | 'payment'>('details')
  const [feePhone, setFeePhone] = useState('')
  const [feePaymentMessage, setFeePaymentMessage] = useState('')
  const [feePaymentId, setFeePaymentId] = useState('')
  const [newUsername, setNewUsername] = useState(username)
  const [accountFullName, setAccountFullName] = useState(fullName.trim())
  const [fullNameDraft, setFullNameDraft] = useState(fullName.trim())
  const [savingName, setSavingName] = useState(false)
  const [profileMessage, setProfileMessage] = useState('')
  const [balanceVisible, setBalanceVisible] = useState(true)
  const depositKey = useRef<string | null>(null)
  const withdrawalKey = useRef<string | null>(null)
  const feePaymentKey = useRef<string | null>(null)
  const router = useRouter()
  const { data: settings } = useSWR<PublicSettings>('/api/settings', fetchPublicSettings, { refreshInterval: 15_000, revalidateOnFocus: true })
  const { data: feePaymentData, mutate: refreshFeePayments } = useSWR<{ payments: WithdrawalFeePayment[] }>(readOnly ? null : '/api/account/withdrawal-fees', accountFetcher, { refreshInterval: 10_000, revalidateOnFocus: true })
  const { data: confirmationData, mutate: refreshConfirmation } = useSWR<{ confirmation: PaidWithdrawal | null }>(readOnly ? null : '/api/account/withdrawal-confirmation', accountFetcher, { refreshInterval: 8_000, revalidateOnFocus: true })
  const withdrawalConfirmation = confirmationData?.confirmation
  const currentWithdrawalAmount = Number(withdrawAmount)
  const canUseCurrentWithdrawal = Number.isSafeInteger(currentWithdrawalAmount) && currentWithdrawalAmount >= 200_000 && currentWithdrawalAmount <= 5_000_000 && fullNamePattern.test(recipientName.trim()) && /^0[67]\d{8}$/.test(withdrawPhone)
  const depositLimits = settings?.deposit ?? DEFAULT_DEPOSIT_LIMITS

  async function removeSelectedHistoryBets() {
    if (readOnly) return
    if (selectedHistoryBetIds.length === 0 || removingHistoryBets) return
    setRemovingHistoryBets(true)
    setBetHistoryMessage('')
    try {
      const response = await fetch('/api/bets/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betIds: selectedHistoryBetIds }),
      })
      const result = await response.json()
      if (!response.ok) {
        setBetHistoryMessage(result.error ?? 'Imeshindikana kuondoa dau kwenye historia.')
        return
      }
      setSelectedHistoryBetIds([])
      setBetHistoryMessage('Dau ulizochagua zimeondolewa kwenye mwonekano wa historia. Rekodi za miamala zimehifadhiwa.')
      router.refresh()
    } catch {
      setBetHistoryMessage('Imeshindikana kuondoa dau kwenye historia. Jaribu tena.')
    } finally {
      setRemovingHistoryBets(false)
    }
  }

  async function startDeposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly) return
    setBusy(true)
    setMessage('')
    depositKey.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/payments/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(amount), phone: depositPhone, provider, idempotencyKey: depositKey.current }),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Imeshindikana kuanzisha malipo.')
        if (response.status >= 500) return
        depositKey.current = null
        return
      }
      depositKey.current = null
      setPaymentId(result.depositId)
      setMessage('Ombi limetumwa. Thibitisha kwenye simu yako, kisha angalia hali hapa chini.')
      router.refresh()
    } catch {
      setMessage('Mtandao haupatikani. Ombi linaweza kuwa limefika; angalia historia kabla ya kujaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  async function refreshPayment(id = paymentId) {
    if (readOnly) return
    if (!id) return
    setBusy(true)
    setMessage('Tunaangalia hali ya malipo…')
    try {
      const response = await fetch(`/api/payments/${encodeURIComponent(id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? 'Hali ya malipo haikupatikana.')
        return
      }
      setMessage(result.status === 'paid' ? 'Malipo yamethibitishwa na pochi imesasishwa.' : result.status === 'failed' ? 'Malipo hayakufanikiwa.' : 'Malipo bado yanasubiri uthibitisho wa simu.')
      router.refresh()
    } catch {
      setMessage('Hali ya malipo haikupatikana. Jaribu tena.')
    } finally {
      setBusy(false)
    }
  }

  function startWithdrawal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly) return
    const amountValue = Number(withdrawAmount)
    if (!Number.isSafeInteger(amountValue) || amountValue < 200000 || amountValue > 5000000) {
      setWithdrawMessage('Kiasi kinapaswa kuwa kati ya TZS 200,000 na TZS 5,000,000.')
      return
    }
    if (Number(balance) < amountValue) {
      setWithdrawMessage(`Salio lako halitoshi. Salio lililopo ni TZS ${Number(balance).toLocaleString('en-TZ')}; unahitaji angalau TZS ${amountValue.toLocaleString('en-TZ')} ili kuendelea.`)
      return
    }
    if (!fullNamePattern.test(recipientName.trim()) || !/^0[67]\d{8}$/.test(withdrawPhone)) {
      setWithdrawMessage('Tafadhali hakiki jina na namba ya mpokeaji.')
      return
    }
    setWithdrawMessage('')
    withdrawalKey.current = null
    feePaymentKey.current = crypto.randomUUID()
    setFeePhone(withdrawPhone)
    setFeePaymentMessage('')
    setFeePaymentId('')
    setWithdrawalStep('payment')
  }

  async function startWithdrawalFeePayment() {
    if (readOnly || busy) return
    const feeAmount = Number(settings?.withdrawal_stages?.tax?.amount_tzs ?? 0)
    if (!Number.isSafeInteger(feeAmount) || feeAmount <= 0) {
      setFeePaymentMessage('Ada ya huduma haijawekwa na Admin.')
      return
    }
    if (!/^0[67]\d{8}$/.test(feePhone)) {
      setFeePaymentMessage('Weka namba sahihi ya simu.')
      return
    }
    setBusy(true)
    setFeePaymentMessage('Tunatuma ombi la malipo kwenye simu yako…')
    try {
      const key = feePaymentKey.current ?? crypto.randomUUID()
      feePaymentKey.current = key
      const response = await fetch('/api/payments/withdrawal-fees', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: feePhone, amount: Number(withdrawAmount), withdrawalPhone: withdrawPhone, withdrawalProvider: withdrawProvider, recipientName: recipientName.trim().replace(/\s+/g, ' '), idempotencyKey: key }),
      })
      const result = await response.json()
      if (!response.ok) { setFeePaymentMessage(result.error ?? 'Ombi la malipo halikufanikiwa.'); return }
      setFeePaymentId(result.feePaymentId)
      setFeePaymentMessage('Ombi limetumwa. Thibitisha malipo kwenye simu yako, kisha bonyeza Angalia malipo.')
    } catch { setFeePaymentMessage('Ombi linaweza kuwa limefika. Angalia hali kabla ya kujaribu tena.') }
    finally { setBusy(false) }
  }

  async function confirmWithdrawalFeeAndSubmit(paymentId = feePaymentId, savedPayment?: WithdrawalFeePayment) {
    if (readOnly || busy || !paymentId) return
    const details = savedPayment ? {
      amount: Number(savedPayment.withdrawal_amount_tzs),
      phone: savedPayment.withdrawal_phone ?? '',
      provider: savedPayment.withdrawal_provider ?? '',
      name: savedPayment.recipient_name ?? '',
    } : {
      amount: Number(withdrawAmount),
      phone: withdrawPhone,
      provider: withdrawProvider,
      name: recipientName.trim().replace(/\s+/g, ' '),
    }
    if (!Number.isSafeInteger(details.amount) || !details.phone || !details.provider || !details.name) {
      setFeePaymentMessage('Taarifa za ombi hili hazijakamilika. Anzisha ombi jipya la withdrawal.')
      return
    }
    setBusy(true)
    setFeePaymentMessage('Tunathibitisha malipo…')
    try {
      const statusResponse = await fetch(`/api/payments/withdrawal-fees/${encodeURIComponent(paymentId)}/status`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
      })
      const statusResult = await statusResponse.json()
      if (!statusResponse.ok) { setFeePaymentMessage(statusResult.error ?? 'Hali ya malipo haikupatikana.'); return }
      if (statusResult.status !== 'paid') {
        setFeePaymentMessage(statusResult.status === 'failed' ? 'Malipo hayakufanikiwa. Hakuna ombi la withdrawal lililotumwa.' : 'Malipo bado yanasubiri uthibitisho wa admin au mfumo wa malipo.')
        return
      }
      setFeePaymentMessage('Malipo yamethibitishwa. Tunatuma ombi lako la withdrawal…')
      const key = withdrawalKey.current ?? crypto.randomUUID()
      withdrawalKey.current = key
      const response = await fetch('/api/payments/disbursements', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feePaymentId: paymentId, amount: details.amount, phone: details.phone, provider: details.provider, recipientName: details.name, idempotencyKey: key }),
      })
      const result = await response.json()
      if (!response.ok) { setWithdrawMessage(result.error ?? 'Ombi la withdrawal halikufanikiwa.'); return }
      setWithdrawMessage(result.message ?? 'Ada imethibitishwa. Ombi lako linasubiri hatua ya Admin.')
      setFeePaymentMessage('Ada imelipwa na kuthibitishwa. Ombi la withdrawal limewasilishwa kwa Admin.')
      setWithdrawalStep('details')
      setFeePaymentId('')
      await refreshFeePayments()
      router.refresh()
    } catch { setFeePaymentMessage('Imeshindikana kuthibitisha malipo au kuwasilisha ombi. Angalia historia kabla ya kujaribu tena.') }
    finally { setBusy(false) }
  }

  async function acknowledgeWithdrawalPaid() {
    const paid = confirmationData?.confirmation
    if (!paid) return
    try {
      const response = await fetch('/api/account/withdrawal-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: paid.id }),
      })
      if (response.ok) await refreshConfirmation()
    } catch {
      await refreshConfirmation()
    }
  }

  async function refreshWithdrawal(id: string) {
    if (readOnly) return
    setBusy(true)
    setWithdrawMessage('Tunaangalia hali ya kutoa fedha…')
    try {
      const response = await fetch(`/api/payments/withdrawals/${encodeURIComponent(id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const result = await response.json()
      if (!response.ok && response.status !== 202) {
        setWithdrawMessage(result.error ?? 'Hali haikupatikana.')
        return
      }
      setWithdrawMessage(result.status === 'paid' ? 'Malipo yametumwa.' : result.status === 'failed' || result.status === 'rejected' ? 'Ombi halikufanikiwa; salio limerejeshwa.' : result.message ?? 'Ombi bado linasubiri uthibitisho.')
      router.refresh()
    } catch {
      setWithdrawMessage('Malipo hayapatikani kwa sasa. Jaribu tena baadaye.')
    } finally {
      setBusy(false)
    }
  }

  async function updateUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly) return
    setProfileMessage('')
    try {
      const response = await fetch('/api/account/username', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newUsername }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Username haikusasishwa.')
      setNewUsername(result.username)
      setProfileMessage('Username imesasishwa.')
      router.refresh()
    } catch (error) {
      setProfileMessage(error instanceof Error ? error.message : 'Username haikusasishwa.')
    }
  }

  async function saveAccountName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly) return
    const normalizedFullName = fullNameDraft.trim().replace(/\s+/g, ' ')
    if (!fullNamePattern.test(normalizedFullName) || normalizedFullName.length > 100) {
      setProfileMessage('Weka majina yako kamili kisha ujaribu tena.')
      return
    }

    setSavingName(true)
    setProfileMessage('')
    try {
      const supabase = createClient()
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError || !user) {
        setProfileMessage('Ingia tena ili kuhifadhi jina lako.')
        return
      }

      const { error: authError } = await supabase.auth.updateUser({
        data: { ...user.user_metadata, full_name: normalizedFullName, display_name: normalizedFullName },
      })
      if (authError) throw authError

      const { data: profile, error: profileError } = await supabase
        .from('lagobet_profiles')
        .update({ display_name: normalizedFullName })
        .eq('user_id', user.id)
        .select('user_id')
        .maybeSingle()
      if (profileError || !profile) {
        setProfileMessage('Jina limehifadhiwa kwa miamala, lakini taarifa za akaunti hazijasasishwa. Jaribu tena.')
        return
      }

      setAccountFullName(normalizedFullName)
      setFullNameDraft(normalizedFullName)
      setRecipientName(normalizedFullName)
      setProfileMessage('Jina limehifadhiwa.')
      router.refresh()
    } catch {
      setProfileMessage('Imeshindikana kuhifadhi jina. Jaribu tena.')
    } finally {
      setSavingName(false)
    }
  }

  async function updateSmsPreference(receiveSms: boolean) {
    if (readOnly || savingSmsPreference) return
    setSavingSmsPreference(true)
    setSmsPreferenceMessage('')
    try {
      const response = await fetch('/api/account/sms-preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optOut: !receiveSms }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Chaguo la SMS halikuhifadhiwa.')
      setSmsOptedOut(result.optOut === true)
      setSmsPreferenceMessage(result.optOut ? 'Hutapokea tena SMS za matangazo.' : 'Utapokea SMS za matangazo.')
    } catch (error) {
      setSmsPreferenceMessage(error instanceof Error ? error.message : 'Chaguo la SMS halikuhifadhiwa.')
    } finally {
      setSavingSmsPreference(false)
    }
  }

  async function copyReferralCode() {
    try {
      await navigator.clipboard.writeText(referralCode)
      setProfileMessage('Referral code imenakiliwa.')
    } catch {
      setProfileMessage('Nakili referral code hii: ' + referralCode)
    }
  }

  async function signOut() {
    if (readOnly) return
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/')
    router.refresh()
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl pb-16 md:px-8">
      <header className="flex items-center justify-between px-4 py-4 md:px-0">
        <Link href={readOnly ? "/elly" : "/"} className="text-lg font-black tracking-wide">LAGO<span className="text-primary">BET</span></Link>
        <div className="flex items-center gap-2">
          <Link href={readOnly ? "/elly" : "/"} className="rounded-lg px-3 py-2 text-sm font-bold text-foreground hover:bg-background">{readOnly ? "Rudi admin" : "Mechi"}</Link>
          <button disabled={readOnly} type="button" onClick={signOut} className="flex min-h-10 items-center gap-2 rounded-lg border border-foreground/30 px-3 text-sm font-bold text-foreground hover:bg-background"><LogOut aria-hidden="true" size={16} /> Toka</button>
        </div>
      </header>

      <section className="mx-4 mt-4 rounded-2xl border border-border bg-card p-4 sm:p-5 md:mx-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-background text-lg font-black text-primary" aria-hidden="true">{(displayName || username || 'L').charAt(0).toUpperCase()}</div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black">{displayName || (username ? `@${username}` : 'Mchezaji')}</h1>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{phone || 'Namba ya simu haipo'}{username && displayName ? ` · @${username}` : ''}</p>
            </div>
          </div>
          <Link href="#account-details" aria-label="Mipangilio ya akaunti" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-foreground/30 text-foreground hover:bg-background"><Settings aria-hidden="true" size={18} /></Link>
        </div>

        <div className="mt-5 rounded-xl bg-background p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Salio lote</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-2xl font-black tracking-tight tabular-nums">{balanceVisible ? formatMoney(balance) : 'TZS ••••••'}</p>
            <button type="button" onClick={() => setBalanceVisible((visible) => !visible)} aria-label={balanceVisible ? 'Ficha salio' : 'Onyesha salio'} className="flex size-10 items-center justify-center rounded-full text-muted-foreground">{balanceVisible ? <Eye aria-hidden="true" size={20} /> : <EyeOff aria-hidden="true" size={20} />}</button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link href="#deposit" className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-center text-sm font-black text-primary-foreground"><ArrowDownToLine aria-hidden="true" size={18} /> Weka fedha</Link>
          <Link href="#withdraw" className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-center text-sm font-black text-primary-foreground"><ArrowUpFromLine aria-hidden="true" size={18} /> Toa fedha</Link>
        </div>
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck aria-hidden="true" size={16} className="text-primary" /> 18+ · Cheza kwa uwajibikaji</p>
      </section>

      <nav className="mx-4 mt-4 overflow-hidden rounded-2xl border border-border bg-card md:mx-0" aria-label="Historia ya akaunti">
        <Link href="#bets-history" className="flex min-h-14 items-center gap-3 border-b border-border px-4 text-sm font-semibold hover:bg-background"><ReceiptText aria-hidden="true" size={18} className="text-primary" /><span className="flex-1">Dau zangu ({bets.length})</span><ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" /></Link>
        <Link href="#wallet-transactions" className="flex min-h-14 items-center gap-3 border-b border-border px-4 text-sm font-semibold hover:bg-background"><History aria-hidden="true" size={18} className="text-primary" /><span className="flex-1">Miamala ({transactions.length})</span><ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" /></Link>
        <Link href="#withdrawal-history" className="flex min-h-14 items-center gap-3 px-4 text-sm font-semibold hover:bg-background"><ArrowUpFromLine aria-hidden="true" size={18} className="text-primary" /><span className="flex-1">Utoaji ({withdrawals.length})</span><ChevronRight aria-hidden="true" size={18} className="text-muted-foreground" /></Link>
      </nav>

      <section className="mt-5 grid gap-4 px-4 lg:grid-cols-2 md:px-0">
        <article id="account-details" className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-black">Taarifa za akaunti</h2>
          <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={updateUsername}><fieldset disabled={readOnly} className="contents">
            <label htmlFor="account-username" className="flex flex-1 flex-col gap-2 text-sm font-semibold">Username<input id="account-username" minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]{3,20}" required value={newUsername} onChange={(event) => setNewUsername(event.target.value)} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" /></label>
            <button type="submit" className="min-h-12 rounded-lg border border-foreground/30 px-4 py-3 text-sm font-bold text-foreground hover:bg-background">Hifadhi</button>
          </fieldset></form>
          {!accountFullName && (
            <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={saveAccountName}><fieldset disabled={readOnly} className="contents">
              <label htmlFor="account-full-name" className="flex flex-1 flex-col gap-2 text-sm font-semibold">Jina kamili<input id="account-full-name" type="text" autoComplete="name" minLength={5} maxLength={100} required value={fullNameDraft} onChange={(event) => setFullNameDraft(event.target.value)} className="min-h-12 rounded-lg border border-border bg-background px-3 text-sm" /></label>
              <button type="submit" disabled={savingName} className="min-h-12 rounded-lg border border-foreground/30 px-4 py-3 text-sm font-bold text-foreground hover:bg-background disabled:opacity-60">{savingName ? 'Inahifadhi…' : 'Hifadhi jina'}</button>
            </fieldset></form>
          )}
          <div className="mt-5 border-t border-border pt-4">
            <p className="text-sm font-semibold">Referral code yako</p>
            <div className="mt-2 flex flex-wrap items-center gap-3"><code className="rounded-lg bg-background px-3 py-2 text-sm font-black tracking-wide">{referralCode || '—'}</code><button type="button" onClick={copyReferralCode} disabled={!referralCode} className="rounded-lg border border-foreground/30 px-3 py-2 text-sm font-bold text-foreground hover:bg-background disabled:opacity-50">Nakili code</button></div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Rafiki akitumia code hii na kuthibitisha deposit yake ya kwanza ya angalau TZS 50,000, wewe na rafiki mtapata TZS 15,000 kila mmoja. Promo code tofauti huongeza TZS 15,000 kwa mtumiaji mpya.</p>
          </div>
          <div className="mt-5 flex items-start justify-between gap-4 border-t border-border pt-4">
            <div className="min-w-0">
              <p id="sms-preference-label" className="text-sm font-semibold">SMS za matangazo</p>
              <p id="sms-preference-description" className="mt-1 text-sm leading-relaxed text-muted-foreground">Pokea ujumbe wa ofa na habari kutoka LAGOBET. SMS za OTP na usalama zitaendelea kutumwa.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!smsOptedOut}
              aria-labelledby="sms-preference-label"
              aria-describedby="sms-preference-description"
              disabled={readOnly || savingSmsPreference}
              onClick={() => updateSmsPreference(smsOptedOut)}
              className={`relative mt-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-border transition-colors disabled:opacity-60 ${smsOptedOut ? 'bg-background' : 'bg-primary'}`}
            >
              <span aria-hidden="true" className={`inline-block size-5 rounded-full bg-foreground transition-transform ${smsOptedOut ? 'translate-x-1' : 'translate-x-6'}`} />
            </button>
          </div>
          {smsPreferenceMessage && <p role="status" aria-live="polite" className="mt-3 rounded-lg border border-border bg-background p-3 text-sm">{smsPreferenceMessage}</p>}
          {profileMessage && <p role="status" aria-live="polite" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm">{profileMessage}</p>}
        </article>
        <article id="deposit" className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-black">Weka fedha kwa simu</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Kiwango cha chini ni {formatMoney(depositLimits.min_tzs)}, cha juu ni {formatMoney(depositLimits.max_tzs)}. Deposit yako ya kwanza ikithibitishwa, TZS 10,000 ya bonasi itaingia moja kwa moja kwenye balance yako.</p>
          <form className="mt-5 flex flex-col gap-4" onSubmit={startDeposit}><fieldset disabled={readOnly} className="contents">
            <div className="flex flex-col gap-2"><label htmlFor="deposit-amount" className="text-sm font-semibold">Kiasi (TZS)</label><input id="deposit-amount" type="number" inputMode="numeric" min={depositLimits.min_tzs} max={depositLimits.max_tzs} step="1" required value={amount} onChange={(event) => { depositKey.current = null; setAmount(event.target.value) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
            <div className="flex flex-col gap-2"><label htmlFor="deposit-phone" className="text-sm font-semibold">Namba ya simu</label><input id="deposit-phone" type="tel" inputMode="tel" autoComplete="tel" pattern="0[67][0-9]{8}" placeholder="0712345678" required value={depositPhone} onChange={(event) => { depositKey.current = null; setDepositPhone(event.target.value) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
            <div className="flex flex-col gap-2"><label htmlFor="deposit-provider" className="text-sm font-semibold">Mtandao wa simu</label><select id="deposit-provider" value={provider} onChange={(event) => { depositKey.current = null; setProvider(event.target.value as (typeof providers)[number]) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm">{providers.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
            <button disabled={readOnly || busy} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-60">{busy ? 'Tafadhali subiri…' : 'Tuma ombi la malipo'}</button>
          </fieldset></form>
          {message && <p role="status" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{message}</p>}
          {paymentId && <button onClick={() => refreshPayment()} disabled={readOnly || busy} className="mt-3 rounded-lg border border-foreground/30 px-4 py-2.5 text-sm font-bold text-foreground hover:bg-background disabled:opacity-60">Angalia hali ya malipo</button>}
        </article>

        <article id="deposit-history" className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-black">Malipo ya hivi karibuni</h2>
          {deposits.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Bado hakuna malipo.</p> : <ul className="mt-4 divide-y divide-border">
            {deposits.map((deposit) => <li key={deposit.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold">{formatMoney(deposit.amount_tzs)}</p><p className="mt-1 text-sm text-muted-foreground">{formatDate(deposit.created_at)}</p>{deposit.provider_reference && <p className="mt-1 text-sm text-muted-foreground">Kumbukumbu: {deposit.provider_reference}</p>}</div><div className="flex items-center gap-2"><span className="rounded-lg border border-border px-3 py-2 text-sm font-semibold capitalize">{deposit.status}</span>{deposit.status === 'pending' && <button onClick={() => refreshPayment(deposit.id)} disabled={readOnly || busy} className="rounded-lg border border-border px-3 py-2 text-sm font-bold">Angalia</button>}</div></li>)}
          </ul>}
        </article>
      </section>

      <section className="mt-5 grid gap-4 px-4 lg:grid-cols-2 md:px-0">
        <article id="withdraw" className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-black">Toa fedha</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Kiwango cha chini ni TZS 200,000.</p>
      
          {withdrawalStep === 'details' ? (
            <>
            <form className="mt-5 flex flex-col gap-4" onSubmit={startWithdrawal}><fieldset disabled={readOnly} className="contents">
              <div className="flex flex-col gap-2"><label htmlFor="withdraw-name" className="text-sm font-semibold">Jina la mpokeaji</label><input id="withdraw-name" autoComplete="name" minLength={2} maxLength={100} required readOnly={Boolean(accountFullName)} value={recipientName} onChange={(event) => { withdrawalKey.current = null; setRecipientName(event.target.value) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm read-only:opacity-75" /></div>
              <div className="flex flex-col gap-2"><label htmlFor="withdraw-amount" className="text-sm font-semibold">Kiasi (TZS)</label><input id="withdraw-amount" type="number" inputMode="numeric" min="200000" max="5000000" step="1" required value={withdrawAmount} onChange={(event) => { withdrawalKey.current = null; setWithdrawAmount(event.target.value) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
              <div className="flex flex-col gap-2"><label htmlFor="withdraw-phone" className="text-sm font-semibold">Namba ya mpokeaji</label><input id="withdraw-phone" type="tel" inputMode="tel" pattern="0[67][0-9]{8}" placeholder="0712345678" required value={withdrawPhone} onChange={(event) => { withdrawalKey.current = null; setWithdrawPhone(event.target.value) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
              <div className="flex flex-col gap-2"><label htmlFor="withdraw-provider" className="text-sm font-semibold">Mtandao wa mpokeaji</label><select id="withdraw-provider" value={withdrawProvider} onChange={(event) => { withdrawalKey.current = null; setWithdrawProvider(event.target.value as (typeof providers)[number]) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm">{providers.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
              <button disabled={readOnly || busy} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-50">Endelea</button>
            </fieldset></form>
            {(feePaymentData?.payments.length ?? 0) > 0 && <div className="mt-5 flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
              <div><h3 className="text-sm font-black">Ada za withdrawal zilizopo</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Baada ya admin kuthibitisha ada kuwa Paid, endelea kutuma ombi lako hapa.</p></div>
              {feePaymentData?.payments.map((payment) => <div key={payment.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><p className="text-sm font-bold">Ada {formatMoney(payment.amount_tzs)} · {payment.status === 'paid' ? 'Paid' : 'Inasubiri'}</p>{hasStoredWithdrawalDetails(payment) ? <p className="mt-1 text-sm text-muted-foreground">Withdrawal {formatMoney(payment.withdrawal_amount_tzs ?? 0)} · {payment.withdrawal_phone} · {payment.withdrawal_provider}</p> : <p className="mt-1 text-sm text-muted-foreground">Ada hii ililipwa kabla ya taarifa za ombi kuhifadhiwa. Jaza taarifa hapo juu kisha uitumie mara moja.</p>}<p className="mt-1 text-xs text-muted-foreground">{formatDate(payment.created_at)}{payment.provider_reference ? ` · ${payment.provider_reference}` : ''}</p></div>
                <button type="button" disabled={readOnly || busy || (!hasStoredWithdrawalDetails(payment) && !canUseCurrentWithdrawal)} onClick={() => { setFeePaymentId(payment.id); void confirmWithdrawalFeeAndSubmit(payment.id, hasStoredWithdrawalDetails(payment) ? payment : undefined) }} className="min-h-11 shrink-0 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-50">{payment.status === 'paid' ? 'Tuma ombi' : 'Angalia ada'}</button>
              </div>)}
              {feePaymentMessage && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-card p-3 text-sm leading-relaxed">{feePaymentMessage}</p>}
            </div>}
            </>
          ) : (
            <div className="mt-5 flex flex-col gap-4">
              <div className="rounded-xl border border-border bg-background p-4">
                <p className="text-sm font-black">Malipo ya Withdrawal</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Ili kukamilisha Withdrawal yako Hakikisha Umekamilisha malipo ya : <strong className="text-foreground">TZS {Number(settings?.withdrawal_stages?.tax?.amount_tzs ?? 0).toLocaleString('en-TZ')}</strong>.</p>
              </div>
              <div className="rounded-xl border border-border p-4">
                <div className="flex items-center justify-between gap-3"><span className="text-sm font-black">Malipo ya Withdrawal</span><span className="rounded-full border border-border px-2 py-1 text-xs font-bold text-muted-foreground">Malipo ya simu</span></div>
                <p className="mt-2 text-sm text-muted-foreground">Push ya malipo itatumwa kwenye namba hii. Hakikisha simu inapatikana na uthibitishe ombi la malipo.</p>
                <label htmlFor="withdrawal-fee-phone" className="mt-4 block text-sm font-semibold">Namba ya simu ya kulipia ada</label>
                <input id="withdrawal-fee-phone" type="tel" inputMode="tel" pattern="0[67][0-9]{8}" placeholder="0712345678" required value={feePhone} onChange={(event) => { setFeePhone(event.target.value); feePaymentKey.current = crypto.randomUUID(); setFeePaymentId(''); setFeePaymentMessage('') }} className="mt-2 min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm" />
              </div>
              {!feePaymentId ? (
                <button type="button" onClick={startWithdrawalFeePayment} disabled={readOnly || busy || !/^0[67]\d{8}$/.test(feePhone)} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-50">{busy ? 'Tafadhali subiri…' : 'LIPA SASA'}</button>
              ) : (
                <button type="button" onClick={() => { void confirmWithdrawalFeeAndSubmit() }} disabled={readOnly || busy} className="min-h-12 w-full rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground disabled:opacity-50">{busy ? 'Inathibitisha…' : 'ANGALIA MALIPO NA ENDELEA'}</button>
              )}
              {feePaymentMessage && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{feePaymentMessage}</p>}
              <button type="button" onClick={() => { setWithdrawalStep('details'); feePaymentKey.current = null; setFeePaymentId(''); setFeePaymentMessage('') }} className="min-h-11 rounded-lg border border-border px-4 text-sm font-bold">Rudi nyuma</button>
            </div>
          )}
          {withdrawMessage && <p role="status" className="mt-4 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{withdrawMessage}</p>}
        </article>

        <article id="withdrawal-history" className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-black">Maombi ya kutoa fedha</h2>
          {withdrawals.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Bado hakuna maombi ya kutoa fedha.</p> : <ul className="mt-4 divide-y divide-border">
            {withdrawals.map((withdrawal) => <li key={withdrawal.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold">{formatMoney(withdrawal.amount_tzs)}</p><p className="mt-1 text-sm text-muted-foreground">{formatDate(withdrawal.created_at)}</p>{withdrawal.provider_reference && <p className="mt-1 text-sm text-muted-foreground">Kumbukumbu: {withdrawal.provider_reference}</p>}</div><div className="flex items-center gap-2"><span className="rounded-lg border border-border px-3 py-2 text-sm font-semibold capitalize">{withdrawal.status === 'approved' ? 'Approved' : withdrawal.status === 'processing' ? 'Inachakatwa' : withdrawal.status.replaceAll('_', ' ')}</span>{!['paid', 'failed', 'rejected'].includes(withdrawal.status) && <button onClick={() => refreshWithdrawal(withdrawal.id)} disabled={readOnly || busy} className="rounded-lg border border-border px-3 py-2 text-sm font-bold">Angalia</button>}</div></li>)}
          </ul>}
        </article>
      </section>

      <section className="mt-5 grid gap-4 px-4 lg:grid-cols-2 md:px-0">
        <article id="bets-history" className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-xl font-black">Dau zangu</h2>
          <div role="tablist" aria-label="Aina ya dau" className="mt-4 grid grid-cols-3 border-b border-border">
            {betTabs.map((tab) => (
              <button key={tab.value} type="button" role="tab" id={`bet-tab-${tab.value}`} aria-selected={betTab === tab.value} aria-controls="bets-tabpanel" onClick={() => { setBetTab(tab.value); setSelectedHistoryBetIds([]); setBetHistoryMessage('') }} className={`min-h-11 border-b-2 text-sm font-bold uppercase tracking-wide ${betTab === tab.value ? 'border-primary bg-primary text-primary-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{tab.label}</button>
            ))}
          </div>
          {!readOnly && betTab === 'settled' && visibleBets.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Chagua dau za kuondoa</span>
                <span className="text-xs leading-relaxed text-muted-foreground">Dau litaondoka kwenye mwonekano huu tu; rekodi za fedha na ukaguzi zitabaki.</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setSelectedHistoryBetIds(selectedHistoryBetIds.length === visibleBets.length ? [] : visibleBets.map((bet) => bet.id))} className="min-h-10 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-card">
                  {selectedHistoryBetIds.length === visibleBets.length ? 'Ondoa chaguo' : 'Chagua yote'}
                </button>
                <button type="button" onClick={removeSelectedHistoryBets} disabled={selectedHistoryBetIds.length === 0 || removingHistoryBets} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-destructive px-3 text-sm font-bold text-destructive-foreground disabled:cursor-not-allowed disabled:opacity-50">
                  <Trash2 aria-hidden="true" size={16} />
                  {removingHistoryBets ? 'Inafuta…' : `Futa (${selectedHistoryBetIds.length})`}
                </button>
              </div>
            </div>
          )}
          {betHistoryMessage && <p role="status" aria-live="polite" className="mt-3 rounded-lg border border-border bg-background p-3 text-sm leading-relaxed">{betHistoryMessage}</p>}
          <div id="bets-tabpanel" role="tabpanel" aria-labelledby={`bet-tab-${betTab}`}>
            {betTab === 'jackpot' ? (
              jackpotEntries.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{betTabs.find((tab) => tab.value === betTab)?.emptyMessage}</p> : <ul className="mt-4 divide-y divide-border">{jackpotEntries.map((entry) => <li key={entry.id}><button type="button" aria-expanded={openJackpotId === entry.id} onClick={() => setOpenJackpotId(openJackpotId === entry.id ? null : entry.id)} className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-background"><div><p className="text-sm font-bold">{entry.jackpot_title}</p><p className="mt-1 text-sm text-muted-foreground">Dau {formatMoney(entry.stake_tzs)} · Sahihi {entry.correct_count ?? 0}/{entry.picks.length} · {formatDate(entry.created_at)}</p></div><div className="text-right"><span className={`text-sm font-semibold ${entry.status === 'won' ? 'text-primary' : entry.status === 'lost' ? 'text-crash' : ''}`}>{jackpotStatusLabels[entry.status]}</span>{entry.status === 'won' && <p className="mt-1 text-sm font-semibold text-primary">+{formatMoney(entry.payout_tzs)}</p>}</div></button>{openJackpotId === entry.id && <ol className="mb-3 space-y-2 rounded-lg bg-background p-3">{entry.picks.map((pick) => { const match = entry.matches?.find((item) => item.id === pick.event_id); return <li key={pick.event_id} className="flex items-center justify-between gap-4 text-sm"><span>{match ? `${match.home_team} vs ${match.away_team}` : pick.event_id}</span><span className="font-bold">{pick.pick}</span></li> })}</ol>}</li>)}</ul>
            ) : visibleBets.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{betTabs.find((tab) => tab.value === betTab)?.emptyMessage}</p> : <ul className="mt-4 divide-y divide-border">{visibleBets.map((bet) => <li key={bet.id} className="flex items-center gap-3 py-2">{!readOnly && betTab === 'settled' && <input type="checkbox" checked={selectedHistoryBetIds.includes(bet.id)} onChange={(event) => setSelectedHistoryBetIds((current) => event.target.checked ? [...current, bet.id] : current.filter((id) => id !== bet.id))} aria-label={`Chagua dau la ${formatMoney(bet.stake_tzs)} la tarehe ${formatDate(bet.created_at)}`} className="size-5 shrink-0 accent-primary" />}<button type="button" onClick={() => setSelectedBetId(bet.id)} className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-4 rounded-lg px-2 text-left hover:bg-background"><div className="min-w-0"><p className="text-sm font-bold">Dau {formatMoney(bet.stake_tzs)}</p><p className="mt-1 text-sm text-muted-foreground">Odds {Number(bet.total_odds).toFixed(2)} · {formatDate(bet.created_at)}</p>{bet.cashed_out_at && <p className="mt-1 text-sm font-semibold text-primary">Umelipwa kwa cash out: {formatMoney(bet.cashout_tzs ?? 0)}</p>}</div><span className={`shrink-0 text-sm font-semibold ${bet.status === 'won' ? 'text-primary' : bet.status === 'lost' ? 'text-crash' : ''}`}>{bet.cashed_out_at ? 'Cash out' : betStatusLabels[bet.status] ?? bet.status}</span></button></li>)}</ul>}
          </div>
        </article>
        <WalletTransactions transactions={transactions} />
      </section>
      <p className="mt-6 text-sm leading-relaxed text-muted-foreground"><Link href={readOnly ? "/elly" : "/"} className="underline underline-offset-4">{readOnly ? "Rudi admin" : "Rudi kwenye mechi"}</Link></p>
      {!readOnly && selectedBetId && <MyBetsSheet open initialBetId={selectedBetId} onClose={closeBetSheet} />}
      {readOnly && selectedBetId && (() => {
        const bet = bets.find((item) => item.id === selectedBetId)
        return bet ? <section role="dialog" aria-modal="true" aria-label="Taarifa za dau — kusoma tu" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"><div className="w-full max-w-md rounded-xl bg-card p-5"><h2 className="font-black">Dau — kusoma tu</h2><p>Dau: {formatMoney(bet.stake_tzs)}</p><p>Odds: {Number(bet.total_odds).toFixed(2)}</p><p>Malipo yanayowezekana: {formatMoney(bet.possible_payout_tzs)}</p><p>Hali: {bet.status}</p><p>{formatDate(bet.created_at)}</p><button type="button" onClick={closeBetSheet} className="mt-4 rounded-lg border px-4 py-2">Funga</button></div></section> : null
      })()}
      {withdrawalConfirmation && <WithdrawalConfirmationDialog confirmation={{ amount: Number(withdrawalConfirmation.amount_tzs), recipientName: withdrawalConfirmation.recipient_name, phone: withdrawalConfirmation.phone, provider: withdrawalConfirmation.provider, status: 'paid', requestId: withdrawalConfirmation.id, reference: withdrawalConfirmation.provider_reference, createdAt: withdrawalConfirmation.created_at }} onClose={() => { void acknowledgeWithdrawalPaid() }} />}
    </main>
  )
}
