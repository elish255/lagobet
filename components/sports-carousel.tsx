'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'

const slides = [
  { src: '/images/lagosbetx-slide-matchday.webp', alt: 'Mchezaji wa soka uwanjani chini ya taa za usiku', title: 'Mechi ziko tayari.', highlight: 'Chagua upande wako.', description: 'Fungua ratiba na ufuatilie michezo unayoipenda.' },
  { src: '/images/lagosbetx-slide-mobile.webp', alt: 'Simu yenye kiolesura cha michezo karibu na uwanja wa soka', title: 'Mchezo popote.', highlight: 'Ukiwa kwenye simu.', description: 'Ratiba na taarifa za michezo katika muonekano unaoendana na simu.' },
  { src: '/images/lagosbetx-slide-fans.webp', alt: 'Mashabiki wakishangilia kwenye uwanja wa soka wakati wa usiku', title: 'Furahia msisimko.', highlight: 'Cheza kwa uwajibikaji.', description: 'Huduma hii ni ya watu wenye miaka 18 na zaidi.' },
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
    <section className="relative isolate flex min-h-48 overflow-hidden rounded-xl border border-border bg-card sm:min-h-56" aria-label="Mabango ya michezo" aria-roledescription="carousel">
      <Image key={slide.src} src={slide.src} alt={slide.alt} fill loading="eager" sizes="(max-width: 768px) 100vw, 1200px" className="-z-20 object-cover object-center" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-background/85 via-background/40 to-transparent" />
      <div className="flex w-full items-center justify-between gap-3 px-5 py-5 sm:px-9">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-background/80 px-3 py-1.5 text-xs font-bold text-brand-text sm:text-sm"><Activity size={15} /> Michezo, kwa uwazi</span>
          <div className="mt-3" aria-live="off" aria-atomic="true">
            <p className="text-2xl font-black leading-tight text-balance sm:text-4xl">{slide.title}<br /><span className="text-brand-text">{slide.highlight}</span></p>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">{slide.description}</p>
          </div>
          <a href="#matches" className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-xs font-black text-primary-foreground transition hover:brightness-110 sm:mt-4 sm:text-sm">Angalia mechi</a>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 self-end" role="group" aria-label="Chagua bango">
          {slides.map((item, index) => <button key={item.src} type="button" aria-label={`Nenda kwenye bango ${index + 1}`} aria-pressed={activeIndex === index} onClick={() => setActiveIndex(index)} className={`h-1.5 rounded-full transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${activeIndex === index ? 'w-6 bg-primary' : 'w-1.5 bg-foreground/60'}`} />)}
        </div>
      </div>
    </section>
  )
}
