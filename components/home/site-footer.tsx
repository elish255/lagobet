'use client'

import Link from 'next/link'
import BrandMark from '@/components/home/brand-mark'

const paymentMethods = ['M-Pesa', 'Mixx by Yas', 'Airtel Money', 'HaloPesa', 'AzamPesa']
const linkClass = 'py-1.5 text-left text-sm font-medium text-on-media/85 transition hover:text-on-media'

type Props = {
  signedIn: boolean
  onMatches: () => void
  onLive: () => void
}

export default function SiteFooter({ signedIn, onMatches, onLive }: Props) {
  return (
    <footer className="mt-3 bg-ticket-summary pb-14 text-on-media xl:pb-4">
      <div className="flex flex-col gap-3 px-4 pt-6">
        <BrandMark size={28} className="text-xl" inverted showIcon={false} />
        <p className="max-w-md text-sm leading-relaxed text-on-media/75 text-pretty">Kila mechi. Kila wakati. Odds za soka, live betting, Aviator na kasino — vyote mahali pamoja.</p>
      </div>

      <nav className="grid grid-cols-2 gap-x-4 px-4 pt-5" aria-label="Viungo vya chini">
        <button type="button" onClick={onMatches} className={linkClass}>Soka</button>
        <button type="button" onClick={onLive} className={linkClass}>Live betting</button>
        <Link href="/aviator" className={linkClass}>Aviator</Link>
        <Link href="/casino" className={linkClass}>Kasino</Link>
        <Link href="/jackpot" className={linkClass}>Jackpot</Link>
        <Link href="/promosheni" className={linkClass}>Promosheni</Link>
        <Link href={signedIn ? '/account' : '/auth?mode=login'} className={linkClass}>{signedIn ? 'Bets zangu' : 'Ingia'}</Link>
        <Link href={signedIn ? '/deposit' : '/auth?mode=signup'} className={linkClass}>{signedIn ? 'Weka pesa' : 'Jisajili'}</Link>
      </nav>

      <div className="mx-4 mt-5 flex flex-col gap-2 border-t border-on-media/10 pt-5">
        <p className="flex items-center gap-2.5 text-sm font-bold">
          <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-crash text-[10px] font-black text-crash">18+</span>
          Cheza kwa uwajibikaji
        </p>
        <p className="text-sm leading-relaxed text-on-media/70">Kubeti ni kwa watu wenye miaka 18 na kuendelea tu. Weka mipaka na ucheze kwa furaha.</p>
        <p className="text-xs leading-relaxed text-on-media/60">{`Malipo: ${paymentMethods.join(' · ')}`}</p>
      </div>

      <p className="mt-5 border-t border-on-media/10 px-4 pt-4 text-center text-xs text-on-media/60">{`© ${new Date().getFullYear()} LAGOBET. Haki zote zimehifadhiwa.`}</p>
    </footer>
  )
}
