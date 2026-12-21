// Browser-only Web Audio helpers for the live (hands-free) voice call.
// Ported from the nazarati2g voice assistant; adds ctx.resume() (iOS/Safari
// start AudioContexts suspended) and PcmPlayer.isPlaying() for the UI.

export const INPUT_RATE = 16000 // mic -> Gemini
export const OUTPUT_RATE = 24000 // Gemini -> speakers

export function floatTo16BitPcmBase64(float32: Float32Array): string {
  const pcm = new Int16Array(float32.length)
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]))
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  const bytes = new Uint8Array(pcm.buffer)
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export function base64ToFloat32(b64: string): Float32Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const pcm = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2))
  const out = new Float32Array(pcm.length)
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 0x8000
  return out
}

/** Static same-origin worklet (public/voice-live/capture-worklet.js). */
const WORKLET_URL = "/voice-live/capture-worklet.js"

/**
 * Captures the mic at 16 kHz and calls onChunk with ~128 ms Float32 frames.
 *
 * Prefers an AudioWorklet loaded from a static file. If the browser or the
 * site's Content-Security-Policy refuses the worklet, it falls back to a
 * ScriptProcessorNode (deprecated but universally supported and needs no
 * script loading), so the call never fails just because of worklet loading.
 */
export class MicCapture {
  private ctx: AudioContext | null = null
  private stream: MediaStream | null = null
  private node: AudioNode | null = null
  private sink: GainNode | null = null

  async start(onChunk: (samples: Float32Array) => void) {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    this.ctx = new AudioContext({ sampleRate: INPUT_RATE })
    await this.ctx.resume().catch(() => {})
    const source = this.ctx.createMediaStreamSource(this.stream)

    try {
      await this.ctx.audioWorklet.addModule(WORKLET_URL)
      const node = new AudioWorkletNode(this.ctx, "cap")
      node.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(e.data)
      source.connect(node) // not connected to destination: no mic echo
      this.node = node
    } catch (err) {
      console.warn("[voice-live] AudioWorklet unavailable, using ScriptProcessor fallback:", err)
      const proc = this.ctx.createScriptProcessor(2048, 1, 1)
      proc.onaudioprocess = (e) => onChunk(new Float32Array(e.inputBuffer.getChannelData(0)))
      // ScriptProcessor only fires while connected to the destination; route it
      // through a muted gain so the caller never hears their own mic.
      this.sink = this.ctx.createGain()
      this.sink.gain.value = 0
      source.connect(proc)
      proc.connect(this.sink)
      this.sink.connect(this.ctx.destination)
      this.node = proc
    }
  }

  async stop() {
    try {
      this.node?.disconnect()
      this.sink?.disconnect()
    } catch {
      /* already disconnected */
    }
    this.stream?.getTracks().forEach((t) => t.stop())
    await this.ctx?.close().catch(() => {})
    this.node = null
    this.sink = null
    this.stream = null
    this.ctx = null
  }
}

/** Gapless 24 kHz PCM playback with instant barge-in (stop). */
export class PcmPlayer {
  private ctx: AudioContext
  private nextStart = 0
  private sources = new Set<AudioBufferSourceNode>()

  constructor() {
    this.ctx = new AudioContext({ sampleRate: OUTPUT_RATE })
    void this.ctx.resume().catch(() => {})
  }

  /** True while queued reply audio is still audible. */
  isPlaying(): boolean {
    return this.sources.size > 0
  }

  enqueue(b64: string) {
    const samples = base64ToFloat32(b64)
    if (!samples.length) return
    const buffer = this.ctx.createBuffer(1, samples.length, OUTPUT_RATE)
    buffer.copyToChannel(new Float32Array(samples), 0)
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.connect(this.ctx.destination)
    this.nextStart = Math.max(this.nextStart, this.ctx.currentTime)
    src.start(this.nextStart)
    this.nextStart += buffer.duration
    this.sources.add(src)
    src.onended = () => this.sources.delete(src)
  }

  /** Call on `interrupted` (user spoke over the bot) or when ending the call. */
  stop() {
    this.sources.forEach((s) => {
      try {
        s.stop()
      } catch {
        /* already stopped */
      }
    })
    this.sources.clear()
    this.nextStart = 0
  }

  async close() {
    this.stop()
    await this.ctx.close().catch(() => {})
  }
}
