let audioContext = null

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return null

  if (!audioContext) audioContext = new AudioContextClass()
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})
  return audioContext
}

function playTone(context, frequency, delay, duration, volume) {
  const start = context.currentTime + delay
  const oscillator = context.createOscillator()
  const gain = context.createGain()

  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(frequency, start)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)

  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + duration + 0.02)
}

export function unlockChatSounds() {
  getAudioContext()
}

export function playSendSound() {
  const context = getAudioContext()
  if (!context) return
  playTone(context, 660, 0, 0.12, 0.12)
  playTone(context, 990, 0.06, 0.16, 0.08)
}

export function playReceiveSound() {
  const context = getAudioContext()
  if (!context) return
  playTone(context, 784, 0, 0.18, 0.1)
  playTone(context, 1046, 0.12, 0.28, 0.08)
}
