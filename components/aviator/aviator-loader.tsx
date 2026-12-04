import { ShieldCheck } from 'lucide-react'
import { AviatorRays } from '@/components/aviator/aviator-rays'

export const AVIATOR_LOADER_MS = 2600

const PARTNERS = ['Lagobet']

type Props = {
  done: boolean
}

export function AviatorLoader({ done }: Props) {
  return (
    <div
      role={done ? undefined : 'status'}
      aria-label={done ? undefined : 'Mchezo unapakia'}
      aria-hidden={done}
      className={`absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 overflow-hidden rounded-xl bg-background px-6 text-center transition-opacity duration-500 ${done ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      <AviatorRays />

      <div className="relative flex flex-col items-center gap-3">
        <p className="text-5xl font-black italic tracking-tight text-crash sm:text-6xl">Aviator</p>
        <p className="flex items-center gap-2 rounded-lg border border-primary/40 bg-card px-3 py-1.5 text-sm font-semibold text-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Mchezo rasmi
        </p>
      </div>

      <div className="relative flex flex-col items-center gap-2">
        <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Washirika</p>
        <ul className="flex flex-wrap justify-center gap-4">
          {PARTNERS.map((name) => (
            <li key={name} className="text-base font-bold text-foreground">
              {name}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative h-1.5 w-48 overflow-hidden rounded-full bg-card">
        <div className="h-full origin-left animate-[aviator-load_2.4s_ease-out_forwards] bg-crash motion-reduce:transform-none" />
      </div>
    </div>
  )
}
