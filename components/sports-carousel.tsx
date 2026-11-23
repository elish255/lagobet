'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'

const slides = [
  { src: '/images/football-night.png', alt: 'Uwanja wa soka ukiwa na mashabiki wakati wa mchezo wa usiku', title: 'Michezo 12.', highlight: 'Ratiba moja.', description: 'Fuatilia ratiba za soka, NBA, NFL, baseball, rugby na michezo mingine kutoka API-Sports.' },
  { src: '/images/football-action.png', alt: 'Wachezaji wawili wakipambana kuwania mpira uwanjani', title: 'Data halisi.', highlight: 'Hakuna ya kubuni.', description: 'Mechi huonekana kadri API za michezo zinavyotoa ratiba. Odds huonyeshwa tu zinapopatikana.' },
  { src: '/images/football-supporters.png', alt: 'Mashabiki wa soka wakishangilia kwenye viwanja vya jioni', title: 'Cheza kwa uwajibikaji.', highlight: 'Miaka 18+.', description: 'KYC na uthibitisho wa umri huhitajika kabla ya kuweka dau au kutoa fedha.' },
]

export default function SportsCarousel() {
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (media.matches) setPaused(true)
    const handlePreference = (event: MediaQueryListEvent) => setPaused(event.matches)
    media.addEventListener('change', handlePreference)
    return () => media.removeEventListener('change', handlePreference)
  }, [])

  useEffect(() => {
    if (paused) return
    const timer = window.setInterval(() => setActiveIndex((index) => (index + 1) % slides.length), 6000)
    return () => window.clearInterval(timer)
  }, [paused])

  const slide = slides[activeIndex]

  return (
    <section className="relative isolate flex min-h-[19rem] overflow-hidden rounded-2xl border border-border bg-card sm:min-h-[23rem]" aria-label="Picha za michezo Lagobet" aria-roledescription="carousel">
      <Image key={slide.src} src={slide.src} alt={slide.alt} fill loading="eager" sizes="(max-width: 768px) 100vw, 1200px" className="-z-20 object-cover object-center" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-background/95 via-background/75 to-background/15" />
      <div className="flex w-full flex-col justify-between gap-8 px-6 py-7 sm:px-10 sm:py-9">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-background/80 px-3 py-2 text-sm font-bold text-primary"><Activity size={16} /> Michezo, kwa uwazi</span>
          <div className="mt-5" aria-live="off" aria-atomic="true">
            <p className="text-3xl font-black leading-tight sm:text-5xl">{slide.title}<br /><span className="text-primary">{slide.highlight}</span></p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">{slide.description}</p>
          </div>
          <a href="#matches" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-black text-primary-foreground transition hover:brightness-110">Angalia mechi</a>
        </div>

      </div>
    </section>
  )
}
