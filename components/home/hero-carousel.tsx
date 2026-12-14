'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

type Tone = 'primary' | 'gold' | 'live'
type Slide = {
  key: string
  image: string
  tag: string
  title: [string, string?]
  description: string
  cta: string
  tone: Tone
  href?: string
  action?: 'matches' | 'live'
}

const slides: Slide[] = [
  { key: 'sports', image: '/images/lagosbetx-slide-matchday.webp', tag: 'Soka · Basketball · Tennis', title: ['Furahia Kila Mchezo,', 'Beti kistaarabu.'], description: 'Odds halisi za michezo mikubwa duniani.', cta: 'Beti sasa', tone: 'primary', action: 'matches' },
  { key: 'live', image: '/images/football-night.webp', tag: 'Live sasa', title: ['Mchezo', 'hausimami.'], description: 'Weka dau mechi zikiendelea uwanjani.', cta: 'Beti live', tone: 'live', action: 'live' },
  { key: 'jackpot', image: '/images/lagosbetx-slide-fans.webp', tag: 'Jackpot', title: ['Sports Jackpot', 'inakusubiri.'], description: 'Chagua 1, X au 2 kwa kila mechi ya raundi.', cta: 'Cheza sasa', tone: 'gold', href: '/jackpot' },
  { key: 'aviator', image: '/images/aviator-banner.webp', tag: 'Crash game', title: ['Toa kabla ndege', 'haijaondoka!'], description: 'Tazama kizidisho kikipanda, toa kwa wakati.', cta: 'Ruka sasa', tone: 'primary', href: '/aviator' },
  { key: 'promo', image: '/images/lagosbetx-slide-mobile.webp', tag: 'Promosheni', title: ['Ofa za', 'Lagobet.'], description: 'Angalia ofa zilizopo kwa wachezaji wetu.', cta: 'Ona ofa', tone: 'gold', href: '/promosheni' },
]

const AUTO_ADVANCE_MS = 5000
const SLIDE_GAP_PX = 8

const tagClass: Record<Tone, string> = {
  primary: 'bg-primary/25 text-primary',
  gold: 'bg-brand-gold/25 text-brand-gold',
  live: 'bg-crash/30 text-on-media',
}
const ctaClass: Record<Tone, string> = {
  primary: 'bg-primary text-primary-foreground',
  gold: 'bg-brand-gold text-brand-deep',
  live: 'bg-crash text-on-media',
}

export default function HeroCarousel({ onMatches, onLive }: { onMatches: () => void; onLive: () => void }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const indexRef = useRef(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(media.matches)
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  function goTo(index: number) {
    const track = trackRef.current
    const slide = track?.children[index] as HTMLElement | undefined
    if (!track || !slide) return
    track.scrollTo({ left: slide.offsetLeft - SLIDE_GAP_PX, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  function syncActiveIndex() {
    const track = trackRef.current
    const first = track?.children[0] as HTMLElement | undefined
    if (!track || !first) return
    const index = Math.min(slides.length - 1, Math.max(0, Math.round(track.scrollLeft / (first.offsetWidth + SLIDE_GAP_PX))))
    if (index === indexRef.current) return
    indexRef.current = index
    setActiveIndex(index)
  }

  useEffect(() => {
    if (paused || reducedMotion) return
    const timer = window.setInterval(() => {
      const track = trackRef.current
      const slide = track?.children[(indexRef.current + 1) % slides.length] as HTMLElement | undefined
      if (track && slide) track.scrollTo({ left: slide.offsetLeft - SLIDE_GAP_PX, behavior: 'smooth' })
    }, AUTO_ADVANCE_MS)
    return () => window.clearInterval(timer)
  }, [paused, reducedMotion])

  return (
    <section
      className="relative pt-2"
      aria-label="Mabango ya Lagobet"
      aria-roledescription="carousel"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div ref={trackRef} onScroll={syncActiveIndex} className="no-scrollbar relative flex snap-x snap-mandatory gap-2 overflow-x-auto px-2">
        {slides.map((slide, index) => {
          const cta = `mt-3 inline-flex h-8 w-fit items-center rounded-full px-4 text-xs font-extrabold ${ctaClass[slide.tone]}`
          return (
            <article key={slide.key} aria-roledescription="slide" aria-label={`${index + 1} kati ya ${slides.length}`} className="relative isolate flex h-44 w-[94%] shrink-0 snap-center flex-col justify-center overflow-hidden rounded-2xl bg-scrim px-5 pb-4 text-on-media sm:h-52 sm:px-8">
              <Image src={slide.image} alt="" fill priority={index === 0} sizes="(max-width: 1280px) 94vw, 760px" className="-z-20 object-cover" />
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-scrim/95 via-scrim/60 to-scrim/10" aria-hidden="true" />
              <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] ${tagClass[slide.tone]}`}>{slide.tag}</span>
              <p className="mt-2 font-mono text-[26px] font-bold leading-[1.05] sm:text-4xl">
                {slide.title[0]}
                {slide.title[1] && <><br />{slide.title[1]}</>}
              </p>
              <p className="mt-1.5 max-w-[16rem] text-xs leading-relaxed text-on-media/75 sm:max-w-sm sm:text-sm">{slide.description}</p>
              {slide.href
                ? <Link href={slide.href} className={cta}>{slide.cta} →</Link>
                : <button type="button" onClick={slide.action === 'live' ? onLive : onMatches} className={cta}>{slide.cta} →</button>}
            </article>
          )
        })}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-1 flex justify-center gap-1" role="group" aria-label="Chagua bango">
        {slides.map((slide, index) => (
          <button key={slide.key} type="button" onClick={() => goTo(index)} aria-label={`Nenda kwenye bango ${index + 1}`} aria-pressed={activeIndex === index} className="pointer-events-auto grid h-5 place-items-center px-0.5">
            <span className={`h-1.5 rounded-full transition-all ${activeIndex === index ? 'w-4 bg-primary' : 'w-1.5 bg-on-media/50'}`} />
          </button>
        ))}
      </div>
    </section>
  )
}
