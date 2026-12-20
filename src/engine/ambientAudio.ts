import type { WorldId } from '../data/worlds.ts'

/**
 * Pure Web Audio API ambient soundscape synthesizer unique to each world.
 * Zero external audio downloads, gentle fade-in/out, and clean disposal.
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private worldGroupGain: GainNode | null = null
  private activeNodes: AudioNode[] = []
  private chimeTimer: number | null = null
  private currentWorld: WorldId | null = null
  private muted = true

  get isMuted(): boolean {
    return this.muted
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = 0.0001
      this.masterGain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private clearActiveNodes(): void {
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer)
      this.chimeTimer = null
    }
    const oldGain = this.worldGroupGain
    const oldNodes = this.activeNodes
    this.worldGroupGain = null
    this.activeNodes = []

    if (this.ctx && oldGain) {
      const now = this.ctx.currentTime
      try {
        oldGain.gain.cancelScheduledValues(now)
        oldGain.gain.setTargetAtTime(0.0001, now, 0.25)
      } catch {
        // ignore audio scheduling edge cases
      }
      window.setTimeout(() => {
        oldNodes.forEach((n) => {
          try {
            if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
              ;(n as OscillatorNode).stop()
            }
            n.disconnect()
          } catch {
            // already stopped
          }
        })
        try {
          oldGain.disconnect()
        } catch {
          // ignore
        }
      }, 950)
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1
      data[i] = (last + 0.04 * white) / 1.04
      last = data[i]
      data[i] *= 2.4
    }
    return buffer
  }

  private playChime(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    volume: number,
    decaySec: number,
    type: OscillatorType = 'sine',
  ): void {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq

    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(volume, now + 0.04)
    g.gain.exponentialRampToValueAtTime(0.0001, now + decaySec)

    osc.connect(g)
    g.connect(dest)
    osc.start(now)
    osc.stop(now + decaySec + 0.08)
  }

  private buildWorldBed(world: WorldId): void {
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return

    this.clearActiveNodes()

    const groupGain = ctx.createGain()
    groupGain.gain.value = 0.0001
    groupGain.connect(this.masterGain)
    this.worldGroupGain = groupGain

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = world === 'galaxy' ? 380 : world === 'nature' ? 680 : 540
    filter.Q.value = 1.2
    filter.connect(groupGain)
    this.activeNodes.push(filter)

    const chords: Record<WorldId, number[]> = {
      galaxy: [55, 82.41, 110, 164.81], // Deep A cosmic fifths
      emotions: [174.61, 220, 261.63, 329.63], // Ethereal Fmaj7 pad
      nature: [146.83, 220, 293.66, 369.99], // Warm Dmaj woodland drone
      christmas: [146.83, 220, 277.18, 329.63], // Shimmering winter Dmaj7
    }

    const freqs = chords[world]
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator()
      osc.type = world === 'galaxy' ? 'sine' : idx % 2 === 0 ? 'sine' : 'triangle'
      osc.frequency.value = f
      osc.detune.value = (idx - 1.5) * 6

      const oscGain = ctx.createGain()
      oscGain.gain.value = world === 'galaxy' ? 0.14 / freqs.length : 0.11 / freqs.length

      osc.connect(oscGain)
      oscGain.connect(filter)
      osc.start()
      this.activeNodes.push(osc, oscGain)
    })

    // Subtle atmospheric breeze / snowy wind bed for Nature & Christmas
    if (world === 'nature' || world === 'christmas' || world === 'galaxy') {
      const noise = ctx.createBufferSource()
      noise.buffer = this.createNoiseBuffer(ctx, 3)
      noise.loop = true

      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = world === 'christmas' ? 520 : world === 'nature' ? 380 : 220
      bp.Q.value = 1.8

      const nGain = ctx.createGain()
      nGain.gain.value = world === 'christmas' ? 0.045 : 0.032

      noise.connect(bp)
      bp.connect(nGain)
      nGain.connect(groupGain)
      noise.start()
      this.activeNodes.push(noise, bp, nGain)
    }

    // Gentle procedural chimes per world
    const scaleNotes: Record<WorldId, number[]> = {
      galaxy: [440, 493.88, 659.25, 880, 987.77],
      emotions: [349.23, 440, 523.25, 659.25, 783.99],
      nature: [293.66, 329.63, 369.99, 440, 587.33, 659.25],
      christmas: [587.33, 659.25, 739.99, 880, 1108.73, 1174.66],
    }

    const notes = scaleNotes[world]
    const intervalMs = world === 'christmas' ? 1750 : world === 'nature' ? 2400 : 3200
    let step = 0
    this.chimeTimer = window.setInterval(() => {
      if (!this.ctx || !this.worldGroupGain || this.muted) return
      const freq = notes[(step * 3 + Math.floor(Math.random() * 2)) % notes.length]
      step++
      this.playChime(
        this.ctx,
        this.worldGroupGain,
        freq,
        world === 'christmas' ? 0.055 : 0.038,
        world === 'christmas' ? 2.4 : 3.2,
        world === 'christmas' ? 'sine' : 'triangle',
      )
    }, intervalMs)

    const now = ctx.currentTime
    groupGain.gain.setTargetAtTime(0.85, now, 0.8)
  }

  enterWorld(world: WorldId): void {
    this.currentWorld = world
    if (!this.muted) {
      this.buildWorldBed(world)
    }
  }

  exitWorld(): void {
    this.currentWorld = null
    this.clearActiveNodes()
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return this.muted

    const now = ctx.currentTime
    if (this.muted) {
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25)
    } else {
      this.masterGain.gain.setTargetAtTime(0.65, now, 0.45)
      if (this.currentWorld && this.activeNodes.length === 0) {
        this.buildWorldBed(this.currentWorld)
      }
    }
    return this.muted
  }

  /** Play a delicate feedback chime for special moments (star born, bloom, tree lit) */
  triggerSparkle(freq = 784): void {
    if (this.muted || !this.ctx || !this.masterGain) return
    this.playChime(this.ctx, this.masterGain, freq, 0.06, 1.8, 'sine')
  }
}

export const ambientAudio = new AmbientAudioEngine()
