'use client'

import { Dialog } from '@base-ui/react/dialog'
import { ArrowUpFromLine, X } from 'lucide-react'
import Link from 'next/link'

export default function HighBalanceWithdrawalDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-foreground/45 backdrop-blur-sm transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[101] flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-2xl outline-none transition duration-200 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0">
          <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
            <div className="flex min-w-0 items-start gap-3">
              <div className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <ArrowUpFromLine aria-hidden="true" size={23} />
              </div>
              <div className="min-w-0 pt-0.5">
                <Dialog.Title className="text-balance text-lg font-black tracking-tight sm:text-xl">
                  FANYA WITHDRAWAL KWANZA NDIPO UWEZE KUWEKA MKEKA
                </Dialog.Title>
                <Dialog.Description className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Salio lako limezidi TZS 5,000,000. Toa fedha kwanza ili uendelee kuweka dau.
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close
              type="button"
              aria-label="Funga ujumbe wa withdrawal"
              className="grid size-11 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <X aria-hidden="true" size={20} />
            </Dialog.Close>
          </header>
          <div className="flex flex-col gap-3 px-5 py-5 sm:px-6">
            <Link
              href="/account#withdraw"
              onClick={onClose}
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowUpFromLine aria-hidden="true" size={18} />
              Nenda Withdrawal
            </Link>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
