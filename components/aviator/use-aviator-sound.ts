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

function playSynthCrash(context: AudioContext) {
  const now = context.currentTime
  const length = Math.floor(context.sampleRate * 0.9)
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) channel[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2

  const noise = context.createBufferSource()
  noise.buffer = buffer
  const noiseFilter = context.createBiquadFilter()
  noiseFilter.type = 'lowpass'
  noiseFilter.frequency.setValueAtTime(3000, now)
  noiseFilter.frequency.exponentialRampToValueAtTime(200, now + 0.8)
  const noiseGain = context.createGain()
  noiseGain.gain.value = 0.35

  const drop = context.createOscillator()
  drop.type = 'square'
  drop.frequency.setValueAtTime(520, now)
  drop.frequency.exponentialRampToValueAtTime(55, now + 0.7)
  const dropGain = context.createGain()
  dropGain.gain.setValueAtTime(0.12, now)
  dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75)

  noise.connect(noiseFilter).connect(noiseGain).connect(context.destination)
  drop.connect(dropGain).connect(context.destination)
  noise.start(now)
  drop.start(now)
  drop.stop(now + 0.8)
}

export function useAviatorSound({ phase, multiplier, flyUrl, crashUrl }: { phase: AviatorPhase; multiplier: number; flyUrl: string | null; crashUrl: string | null }) {
  const [enabled, setEnabled] = useState(false)
  const contextRef = useRef<AudioContext | null>(null)
  const synthRef = useRef<SynthEngine | null>(null)
  const flyAudioRef = useRef<HTMLAudioElement | null>(null)
  const crashAudioRef = useRef<HTMLAudioElement | null>(null)
  const previousPhase = useRef<AviatorPhase>(phase)

  useEffect(() => {
    setEnabled(window.localStorage.getItem(STORAGE_KEY) === 'on')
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
      if (crashAudioRef.current) {
        crashAudioRef.current.currentTime = 0
        void crashAudioRef.current.play().catch(() => undefined)
      } else {
        const context = ensureContext()
        if (context && context.state === 'running') playSynthCrash(context)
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

  const toggle = useCallback(() => {
    const next = !enabled
    window.localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off')
    if (next) ensureContext()
    setEnabled(next)
  }, [enabled, ensureContext])

  return { enabled, toggle }
}
