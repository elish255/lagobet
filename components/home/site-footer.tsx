'use client'

import Link from 'next/link'
import BrandMark from '@/components/home/brand-mark'

const paymentMethods = ['M-Pesa', 'Tigo Pesa', 'Airtel Money', 'Halopesa', 'Azampesa']
const linkClass = 'border-b border-border py-2 text-left text-xs font-medium text-muted-foreground transition hover:text-foreground'

type Props = {
  signedIn: boolean
  onMatches: () => void
  onLive: () => void
}

export default function SiteFooter({ signedIn, onMatches, onLive }: Props) {
  return (
    <footer className="mt-3 border-t border-border bg-card pb-12 xl:pb-4">
      <div className="px-3.5 pt-4">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Njia za malipo</h2>
        <ul className="mt-2.5 flex flex-wrap gap-2">
          {paymentMethods.map((method) => (
            <li key={method} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-bold text-foreground">{method}</li>
          ))}
        </ul>
      </div>

      <div className="mx-3.5 mt-3.5 flex items-center gap-3 rounded-xl border border-border bg-surface p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-crash text-sm font-black text-on-media">18+</span>
        <div>
          <p className="text-xs font-bold text-foreground">Cheza kwa uwajibikaji</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Kubeti ni burudani tu. Weka dau unaloweza kumudu kupoteza, na tafuta msaada ukihisi una tatizo.</p>
        </div>
      </div>

      <nav className="mx-3.5 mt-3 grid grid-cols-2 gap-x-3" aria-label="Viungo vya chini">
        <button type="button" onClick={onMatches} className={linkClass}>Mechi zote</button>
        <button type="button" onClick={onLive} className={linkClass}>Mechi za live</button>
        <Link href="/jackpot" className={linkClass}>Jackpot</Link>
        <Link href="/casino" className={linkClass}>Kasino</Link>
        <Link href="/promosheni" className={linkClass}>Promosheni</Link>
        <Link href={signedIn ? '/account' : '/auth?mode=login'} className={linkClass}>{signedIn ? 'Pochi na akaunti' : 'Ingia'}</Link>
      </nav>

      <div className="flex flex-col items-center gap-1 px-3.5 pb-3 pt-4 text-center">
        <BrandMark size={24} className="text-base" />
        <p className="mt-1 text-xs text-muted-foreground">© {new Date().getFullYear()} Lagobet. Haki zote zimehifadhiwa.</p>
        <p className="text-xs text-muted-foreground">Odds na ratiba hutegemea upatikanaji wa provider.</p>
      </div>
    </footer>
  )
}
