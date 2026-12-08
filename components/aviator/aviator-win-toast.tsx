'use client'

import { useEffect } from 'react'
import { X } from 'lucide-react'
import { formatTzs } from '@/lib/aviator'

const WIN_TOAST_MS = 4000

export type AviatorWinNotice = { multiplier: number; payout: number }

export function AviatorWinToast({ notice, onDismiss }: { notice: AviatorWinNotice; onDismiss: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, WIN_TOAST_MS)
    return () => window.clearTimeout(timer)
  }, [onDismiss])

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-primary bg-card p-4 shadow-lg"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Umeshinda</p>
          <p className="mt-1 text-2xl font-black tabular-nums text-foreground">TZS {formatTzs(notice.payout)}</p>
          <p className="mt-1 text-sm text-muted-foreground">Umetoa kwa {notice.multiplier.toFixed(2)}x.</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Funga arifa ya ushindi"
          className="shrink-0 rounded-full p-1 text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
