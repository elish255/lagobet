'use client'

import { useSyncExternalStore } from 'react'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installedThisSession = false
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installedThisSession = true
    notify()
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function subscribeToNothing() {
  return () => {}
}

function isRunningAsInstalledApp() {
  const standaloneNavigator = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || Boolean(standaloneNavigator.standalone)
}

function isIOSDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function useAppInstall() {
  const canPrompt = useSyncExternalStore(subscribe, () => deferredPrompt !== null, () => false)
  const isInstalled = useSyncExternalStore(
    subscribe,
    () => installedThisSession || isRunningAsInstalledApp(),
    () => false,
  )
  const isIOS = useSyncExternalStore(subscribeToNothing, isIOSDevice, () => false)

  async function install() {
    const promptEvent = deferredPrompt
    if (!promptEvent) return
    deferredPrompt = null
    notify()
    await promptEvent.prompt()
    await promptEvent.userChoice
  }

  return { canPrompt, isInstalled, isIOS, install }
}
