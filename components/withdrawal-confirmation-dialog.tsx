'use client'

import { Dialog } from '@base-ui/react/dialog'
import { CheckCircle2, Clock3, X } from 'lucide-react'
import { formatDate, formatMoney } from '@/lib/wallet'

type WithdrawalConfirmation = {
  amount: number
  recipientName: string
  phone: string
  provider: string
  status: string
  requestId: string
  reference: string | null
  createdAt: string
}

function getStatusLabel(status: string) {
  switch (status) {
    case 'pending_admin':
      return 'Inasubiri idhini ya admin'
    case 'pending':
      return 'Inasubiri uthibitisho'
    case 'approved':
      return 'Approved'
    case 'processing':
      return 'Inachakatwa'
    case 'paid':
    case 'success':
      return 'Imekamilika'
    case 'failed':
      return 'Imeshindikana'
    case 'rejected':
      return 'Limekataliwa'
    default:
      return status.replaceAll('_', ' ')
  }
}

function getStatusMessage(status: string) {
  switch (status) {
    case 'pending_admin':
      return 'Ombi linasubiri idhini ya admin.'
    case 'pending':
      return 'Ombi linasubiri uthibitisho wa malipo.'
    case 'approved':
      return 'Ombi limeidhinishwa. Malipo yatawekwa Paid baada ya admin kutuma fedha na kuthibitisha.'
    case 'processing':
      return 'Payout inachakatwa na inasubiri kukamilika.'
    case 'paid':
    case 'success':
      return 'Malipo yamekamilika.'
    case 'failed':
    case 'rejected':
      return 'Ombi halikufanikiwa.'
    default:
      return 'Ombi lako la kutoa fedha limepokelewa.'
  }
}

export default function WithdrawalConfirmationDialog({
  confirmation,
  onClose,
}: {
  confirmation: WithdrawalConfirmation
  onClose: () => void
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 bg-foreground/45 backdrop-blur-sm transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-2xl outline-none transition duration-200 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0">
          {confirmation.status === 'paid' ? <div className="flex flex-col items-center px-6 py-8 text-center sm:px-8 sm:py-10">
            <div className="grid size-20 place-items-center rounded-full bg-primary/10 text-primary"><CheckCircle2 aria-hidden="true" size={40} /></div>
            <Dialog.Title className="mt-6 text-2xl font-black tracking-tight">Fedha zimetumwa!</Dialog.Title>
            <p className="mt-2 text-4xl font-black tracking-tight tabular-nums text-primary">{formatMoney(confirmation.amount)}</p>
            <Dialog.Description className="mt-4 max-w-sm text-base leading-relaxed text-muted-foreground">Fedha zako zimetumwa kwenye akaunti yako kwa mafanikio.</Dialog.Description>
            <Dialog.Close type="button" className="mt-7 min-h-14 w-full rounded-xl bg-primary px-5 text-base font-black text-primary-foreground transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Done</Dialog.Close>
          </div> : <>
          <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
            <div className="flex min-w-0 items-start gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <CheckCircle2 aria-hidden="true" size={24} />
              </div>
              <div className="min-w-0 pt-0.5">
                <Dialog.Title className="text-lg font-black tracking-tight sm:text-xl">Ombi limepokelewa</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm leading-relaxed text-muted-foreground">Ombi lako la kutoa fedha limepokelewa.</Dialog.Description>
              </div>
            </div>
            <Dialog.Close type="button" aria-label="Funga dirisha la uthibitisho" className="grid size-11 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <X aria-hidden="true" size={20} />
            </Dialog.Close>
          </header>

          <div className="flex flex-col gap-5 px-5 py-5 sm:px-6">
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Kiasi kilichoombwa</p>
              <p className="mt-2 text-3xl font-black tracking-tight tabular-nums text-foreground">{formatMoney(confirmation.amount)}</p>
            </div>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted-foreground">Jina la mpokeaji</dt>
                <dd className="mt-1 break-words text-sm font-bold">{confirmation.recipientName}</dd>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted-foreground">Namba ya mpokeaji</dt>
                <dd className="mt-1 text-sm font-bold tabular-nums">{confirmation.phone}</dd>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted-foreground">Mtandao wa malipo</dt>
                <dd className="mt-1 text-sm font-bold">{confirmation.provider}</dd>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted-foreground">Hali ya ombi</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm font-bold">
                  <Clock3 aria-hidden="true" size={16} className="shrink-0 text-primary" />
                  <span>{getStatusLabel(confirmation.status)}</span>
                </dd>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted-foreground">Namba ya ombi</dt>
                <dd className="mt-1 break-all font-mono text-xs font-semibold">{confirmation.requestId || '—'}</dd>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <dt className="text-xs font-semibold text-muted-foreground">Tarehe na muda</dt>
                <dd className="mt-1 text-sm font-semibold">{formatDate(confirmation.createdAt)}</dd>
              </div>
              {confirmation.reference && (
                <div className="rounded-xl border border-border bg-background p-3 sm:col-span-2">
                  <dt className="text-xs font-semibold text-muted-foreground">Kumbukumbu ya malipo</dt>
                  <dd className="mt-1 break-all font-mono text-sm font-semibold">{confirmation.reference}</dd>
                </div>
              )}
            </dl>

            <div className="rounded-xl bg-muted p-4">
              <p className="text-sm font-bold">{getStatusMessage(confirmation.status)}</p>
              {confirmation.status === 'pending_admin' && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Kiasi kimetengwa kwenye pochi yako.</p>}
            </div>
          </div>
          </>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
