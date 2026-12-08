'use client'

import { Download, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useLanguage } from '@/components/language-provider'
import { useAppInstall } from '@/components/use-app-install'

const DISMISSED_KEY = 'lagobet-install-dismissed'
const AUTO_PROMPT_DELAY_MS = 4000

function AppInstallDialog({ onClose }: { onClose: () => void }) {
  const { language } = useLanguage()
  const { canPrompt, isIOS, install } = useAppInstall()
  const titleId = useId()
  const isSwahili = language === 'sw'

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleInstall() {
    onClose()
    void install()
  }

  const title = isSwahili ? 'Pakua app ya Lagobet' : 'Download the Lagobet app'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative w-full max-w-sm rounded-2xl border border-brand-gold/40 bg-brand-deep p-6 text-background shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-lg text-background/70 transition hover:text-brand-gold"
          aria-label={isSwahili ? 'Funga' : 'Close'}
        >
          <X size={18} aria-hidden="true" />
        </button>
        <span className="grid size-12 place-items-center rounded-xl bg-brand-gold text-brand-deep">
          <Download size={24} aria-hidden="true" />
        </span>
        <h2 id={titleId} className="mt-4 text-lg font-black text-background">{title}</h2>

        {canPrompt && (
          <>
            <p className="mt-2 text-sm leading-relaxed text-background/75">
              {isSwahili
                ? 'Ruhusu kupakua app ili upate odds, live na salio lako kwa haraka zaidi, bila kufungua browser.'
                : 'Allow the download to get odds, live matches and your balance faster, without opening the browser.'}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button type="button" autoFocus onClick={handleInstall} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110">
                {isSwahili ? 'Ruhusu kupakua' : 'Allow download'}
              </button>
              <button type="button" onClick={onClose} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-background/30 px-4 text-sm font-bold text-background transition hover:border-brand-gold">
                {isSwahili ? 'Sio sasa' : 'Not now'}
              </button>
            </div>
          </>
        )}

        {!canPrompt && (
          <>
            <p className="mt-2 text-sm leading-relaxed text-background/75">
              {isIOS
                ? isSwahili
                  ? 'Gusa kitufe cha Share chini ya browser, kisha chagua Add to Home Screen.'
                  : 'Tap the Share button in your browser, then choose Add to Home Screen.'
                : isSwahili
                  ? 'Fungua menu ya browser yako, kisha chagua Install app au Add to Home screen.'
                  : 'Open your browser menu, then choose Install app or Add to Home screen.'}
            </p>
            <button type="button" autoFocus onClick={onClose} className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-black text-primary-foreground transition hover:brightness-110">
              {isSwahili ? 'Sawa' : 'OK'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export function AppInstallButton() {
  const { language } = useLanguage()
  const { isInstalled } = useAppInstall()
  const [open, setOpen] = useState(false)
  const isSwahili = language === 'sw'

  if (isInstalled) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-black text-foreground transition hover:border-primary"
        aria-label={isSwahili ? 'Pakua app ya Lagobet' : 'Download the Lagobet app'}
        title={isSwahili ? 'Pakua app' : 'Download app'}
      >
        <Download size={16} aria-hidden="true" />
        <span className="hidden sm:inline">{isSwahili ? 'Pakua app' : 'Download app'}</span>
      </button>
      {open && <AppInstallDialog onClose={() => setOpen(false)} />}
    </>
  )
}

export function AppInstallPrompt() {
  const { canPrompt, isInstalled, isIOS } = useAppInstall()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js')
    }
  }, [])

  useEffect(() => {
    if (isInstalled || !(canPrompt || isIOS) || sessionStorage.getItem(DISMISSED_KEY)) return
    const timer = window.setTimeout(() => setOpen(true), AUTO_PROMPT_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [canPrompt, isIOS, isInstalled])

  if (!open) return null

  function dismiss() {
    sessionStorage.setItem(DISMISSED_KEY, '1')
    setOpen(false)
  }

  return <AppInstallDialog onClose={dismiss} />
}
