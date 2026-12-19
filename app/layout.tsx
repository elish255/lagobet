import { Analytics } from '@vercel/analytics/next'
import { Suspense } from 'react'
import { AppInstallPrompt } from '@/components/app-install'
import { BottomNav } from '@/components/bottom-nav'
import InsufficientBalanceAlert from '@/components/insufficient-balance-alert'
import { LanguageProvider } from '@/components/language-provider'
import { THEME_INIT_SCRIPT } from '@/lib/theme'
import { Barlow_Condensed, Manrope } from 'next/font/google'
import type { Metadata, Viewport } from 'next'
import './globals.css'

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })
const barlowCondensed = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700', '900'], variable: '--font-barlow' })

const SITE_TITLE = 'Lagobet — Michezo, ratiba na pochi'
const SITE_DESCRIPTION =
  'Fuatilia ratiba za soka, AFL, baseball, basketball, Formula 1, handball, hockey, MMA, NBA, NFL, rugby na volleyball kwenye Lagobet.'
const SOCIAL_IMAGE = {
  url: '/images/social-preview.jpg',
  width: 1200,
  height: 630,
  type: 'image/jpeg',
  alt: 'Nembo ya Lagobet yenye kauli mbiu Furahia kila mchezo',
}

export const metadata: Metadata = {
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  generator: 'v0.app',
  openGraph: {
    type: 'website',
    siteName: 'Lagobet',
    locale: 'sw_TZ',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SOCIAL_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SOCIAL_IMAGE],
  },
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
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e41827' },
    { media: '(prefers-color-scheme: dark)', color: '#b3111d' },
  ],
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    // The inline script sets the saved theme class before first paint, which React cannot know about on the server.
    <html lang="sw" suppressHydrationWarning className={`${manrope.variable} ${barlowCondensed.variable} bg-background`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased pb-[calc(5rem+env(safe-area-inset-bottom))]">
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
