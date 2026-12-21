import { Trophy } from 'lucide-react'

export default function Loading() {
  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Inapakia ukurasa...</span>
      <div className="flex flex-col items-center gap-4 motion-safe:animate-[lagobet-fade-in_0.4s_ease-out]">
        <span className="grid size-16 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg motion-safe:animate-[lagobet-logo-pulse_1.6s_ease-in-out_infinite]">
          <Trophy size={32} aria-hidden="true" />
        </span>
        <p className="text-2xl font-extrabold tracking-tight text-foreground">LAGOBET</p>
      </div>
      <div className="h-1 w-40 overflow-hidden rounded-full bg-card" aria-hidden="true">
        <div className="h-full w-1/2 rounded-full bg-primary motion-safe:animate-[lagobet-loader-slide_1.2s_ease-in-out_infinite]" />
      </div>
    </main>
  )
}
