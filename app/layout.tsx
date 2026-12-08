import { Analytics } from '@vercel/analytics/next'
import { Suspense } from 'react'
import { AppInstallPrompt } from '@/components/app-install'
import { BottomNav } from '@/components/bottom-nav'
import InsufficientBalanceAlert from '@/components/insufficient-balance-alert'
import { LanguageProvider } from '@/components/language-provider'
import { Geist, Geist_Mono } from 'next/font/google'
import type { Metadata, Viewport } from 'next'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

export const metadata: Metadata = {
  title: 'Lagobet — Michezo, ratiba na pochi',
  description: 'Fuatilia ratiba za soka, AFL, baseball, basketball, Formula 1, handball, hockey, MMA, NBA, NFL, rugby na volleyball kwenye Lagobet.',
  generator: 'v0.app',
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    title: 'Lagobet',
    statusBarStyle: 'default',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#ffffff',
  userScalable: true,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="sw" className={`${geist.variable} ${geistMono.variable} bg-background`}>
      <body className="font-sans antialiased pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <LanguageProvider>
          {children}
          <InsufficientBalanceAlert />
          <AppInstallPrompt />
          <Suspense fallback={null}>
            <BottomNav />
          </Suspense>
          {process.env.NODE_ENV === 'production' && <Analytics />}
        </LanguageProvider>
      </body>
    </html>
  )
}
