let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    if (!ctx) ctx = new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function chime(c: AudioContext, at: number, freq: number, dur = 0.22) {
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq, at)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  osc.connect(gain)
  gain.connect(c.destination)
  osc.start(at)
  osc.stop(at + dur + 0.02)
}

/** Double bell (two ding-dong pairs), Web Audio API. */
export function playDoubleBell() {
  const c = getCtx()
  if (!c) return
  const t = c.currentTime + 0.02
  chime(c, t, 880)
  chime(c, t + 0.16, 1174.66)
  chime(c, t + 0.42, 880)
  chime(c, t + 0.58, 1174.66)
}

export function playSingleBell() {
  const c = getCtx()
  if (!c) return
  const t = c.currentTime + 0.02
  chime(c, t, 880)
  chime(c, t + 0.16, 1174.66)
}

export function unlockAudio() {
  getCtx()
}
