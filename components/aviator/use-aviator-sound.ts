'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { AviatorPhase } from '@/lib/aviator'

const STORAGE_KEY = 'lagobet:aviator-sound'

type SynthEngine = { stop: () => void; setMultiplier: (value: number) => void }

function createSynthEngine(context: AudioContext): SynthEngine {
  const master = context.createGain()
  master.gain.setValueAtTime(0.0001, context.currentTime)
  master.gain.exponentialRampToValueAtTime(0.09, context.currentTime + 0.4)

  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 700

  const body = context.createOscillator()
  body.type = 'sawtooth'
  body.frequency.value = 85
  const whine = context.createOscillator()
  whine.type = 'triangle'
  whine.frequency.value = 340
  const whineGain = context.createGain()
  whineGain.gain.value = 0.35

  const wobble = context.createOscillator()
  wobble.frequency.value = 9
  const wobbleDepth = context.createGain()
  wobbleDepth.gain.value = 4
  wobble.connect(wobbleDepth).connect(body.frequency)

  body.connect(filter)
  whine.connect(whineGain).connect(filter)
  filter.connect(master).connect(context.destination)
  body.start()
  whine.start()
  wobble.start()

  return {
    setMultiplier(value) {
      const lift = Math.min(Math.log(Math.max(value, 1)) * 1.4, 4)
      const at = context.currentTime + 0.08
      body.frequency.linearRampToValueAtTime(85 + lift * 45, at)
      whine.frequency.linearRampToValueAtTime(340 + lift * 180, at)
      filter.frequency.linearRampToValueAtTime(700 + lift * 500, at)
    },
    stop() {
      const now = context.currentTime
      master.gain.cancelScheduledValues(now)
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now)
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.15)
      for (const node of [body, whine, wobble]) node.stop(now + 0.2)
    },
  }
}

const CRASH_SOUND_SECONDS = 1.3

// Matches the fly-away animation: a rising whoosh as the plane exits, the engine dying out, and a low boom.
function playSynthCrash(context: AudioContext) {
  const now = context.currentTime
  const end = now + CRASH_SOUND_SECONDS

  const bus = context.createDynamicsCompressor()
  bus.threshold.value = -14
  bus.ratio.value = 4
  const master = context.createGain()
  master.gain.value = 0.9
  bus.connect(master).connect(context.destination)

  const length = Math.floor(context.sampleRate * CRASH_SOUND_SECONDS)
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) channel[i] = Math.random() * 2 - 1

  const whoosh = context.createBufferSource()
  whoosh.buffer = buffer
  const whooshFilter = context.createBiquadFilter()
  whooshFilter.type = 'bandpass'
  whooshFilter.Q.value = 1.4
  whooshFilter.frequency.setValueAtTime(350, now)
  whooshFilter.frequency.exponentialRampToValueAtTime(2800, now + 0.85)
  const whooshGain = context.createGain()
  whooshGain.gain.setValueAtTime(0.0001, now)
  whooshGain.gain.exponentialRampToValueAtTime(0.55, now + 0.12)
  whooshGain.gain.exponentialRampToValueAtTime(0.0001, end)
  whoosh.connect(whooshFilter).connect(whooshGain).connect(bus)

  const engine = context.createOscillator()
  engine.type = 'sawtooth'
  engine.frequency.setValueAtTime(190, now)
  engine.frequency.exponentialRampToValueAtTime(55, now + 0.9)
  const engineFilter = context.createBiquadFilter()
  engineFilter.type = 'lowpass'
  engineFilter.frequency.setValueAtTime(1400, now)
  engineFilter.frequency.exponentialRampToValueAtTime(220, now + 0.9)
  const engineGain = context.createGain()
  engineGain.gain.setValueAtTime(0.14, now)
  engineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95)
  engine.connect(engineFilter).connect(engineGain).connect(bus)

  const boom = context.createOscillator()
  boom.type = 'sine'
  boom.frequency.setValueAtTime(110, now)
  boom.frequency.exponentialRampToValueAtTime(38, now + 0.4)
  const boomGain = context.createGain()
  boomGain.gain.setValueAtTime(0.0001, now)
  boomGain.gain.exponentialRampToValueAtTime(0.6, now + 0.015)
  boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45)
  boom.connect(boomGain).connect(bus)

  whoosh.start(now)
  engine.start(now)
  boom.start(now)
  whoosh.stop(end)
  engine.stop(now + 1)
  boom.stop(now + 0.5)
  whoosh.onended = () => master.disconnect()
}

// A short rising two-note chime, played once when a bet is cashed out.
function playSynthCashout(context: AudioContext) {
  const now = context.currentTime
  const master = context.createGain()
  master.gain.value = 0.5
  master.connect(context.destination)

  for (const [index, frequency] of [660, 990].entries()) {
    const start = now + index * 0.09
    const tone = context.createOscillator()
    tone.type = 'triangle'
    tone.frequency.value = frequency
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(0.5, start + 0.02)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.35)
    tone.connect(envelope).connect(master)
    tone.start(start)
    tone.stop(start + 0.4)
  }
}

export function useAviatorSound({ phase, multiplier, flyUrl, crashUrl }: { phase: AviatorPhase; multiplier: number; flyUrl: string | null; crashUrl: string | null }) {
  const [enabled, setEnabled] = useState(false)
  const contextRef = useRef<AudioContext | null>(null)
  const synthRef = useRef<SynthEngine | null>(null)
  const flyAudioRef = useRef<HTMLAudioElement | null>(null)
  const crashAudioRef = useRef<HTMLAudioElement | null>(null)
  const previousPhase = useRef<AviatorPhase>(phase)

  useEffect(() => {
    setEnabled(window.localStorage.getItem(STORAGE_KEY) !== 'off')
  }, [])

  const ensureContext = useCallback(() => {
    if (!contextRef.current) {
      const AudioContextClass = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextClass) return null
      contextRef.current = new AudioContextClass()
    }
    if (contextRef.current.state === 'suspended') void contextRef.current.resume()
    return contextRef.current
  }, [])

  useEffect(() => {
    if (!enabled) return
    const unlock = () => {
      ensureContext()
      flyAudioRef.current?.load()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [enabled, ensureContext])

  useEffect(() => {
    flyAudioRef.current?.pause()
    flyAudioRef.current = flyUrl ? Object.assign(new Audio(flyUrl), { loop: true, preload: 'auto', volume: 0.6 }) : null
    crashAudioRef.current = crashUrl ? Object.assign(new Audio(crashUrl), { preload: 'auto', volume: 0.9 }) : null
  }, [flyUrl, crashUrl])

  const flyingActive = useRef(false)

  const stopFlying = useCallback(() => {
    flyingActive.current = false
    synthRef.current?.stop()
    synthRef.current = null
    if (flyAudioRef.current) {
      flyAudioRef.current.pause()
      flyAudioRef.current.currentTime = 0
    }
  }, [])

  const startFlying = useCallback(() => {
    if (flyingActive.current) return
    if (flyAudioRef.current) {
      flyingActive.current = true
      flyAudioRef.current.playbackRate = 1
      void flyAudioRef.current.play().catch(() => {
        flyingActive.current = false
      })
      return
    }
    const context = ensureContext()
    if (context && context.state === 'running') {
      synthRef.current = createSynthEngine(context)
      flyingActive.current = true
    }
  }, [ensureContext])

  useEffect(() => {
    const previous = previousPhase.current
    previousPhase.current = phase
    if (!enabled) {
      stopFlying()
      return
    }
    if (phase === 'flying') return
    stopFlying()
    if (phase === 'crashed' && previous === 'flying') {
      const playSynth = () => {
        const context = ensureContext()
        if (context && context.state === 'running') playSynthCrash(context)
      }
      if (crashAudioRef.current) {
        crashAudioRef.current.currentTime = 0
        void crashAudioRef.current.play().catch(playSynth)
      } else {
        playSynth()
      }
    }
  }, [phase, enabled, ensureContext, stopFlying])

  useEffect(() => {
    if (!enabled || phase !== 'flying') return
    startFlying()
    synthRef.current?.setMultiplier(multiplier)
    if (flyAudioRef.current && flyingActive.current) flyAudioRef.current.playbackRate = Math.min(1 + (multiplier - 1) * 0.04, 1.5)
  }, [enabled, phase, multiplier, startFlying])

  useEffect(() => {
    stopFlying()
  }, [flyUrl, stopFlying])

  useEffect(() => () => {
    stopFlying()
    void contextRef.current?.close()
    contextRef.current = null
  }, [stopFlying])

  const playCashout = useCallback(() => {
    if (!enabled) return
    const context = ensureContext()
    if (context && context.state === 'running') playSynthCashout(context)
  }, [enabled, ensureContext])

  const toggle = useCallback(() => {
    const next = !enabled
    window.localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off')
    if (next) ensureContext()
    setEnabled(next)
  }, [enabled, ensureContext])

  return { enabled, toggle, playCashout }
}
