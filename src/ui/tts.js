// Texto a voz (TTS) con la API SpeechSynthesis del navegador (§6.7).
// Notas largas: las frases se agrupan en trozos de ≤500 palabras que se
// encadenan (con pausa opcional entre párrafos) para no trabar la lectura.

export function chunkSentences(sentences, maxWords = 500) {
  const chunks = []
  let current = []
  let currentWords = 0
  let consumed = 0
  for (const s of sentences) {
    const w = (String(s).match(/[\p{L}\p{N}]+/gu) || []).length
    if (current.length && currentWords + w > maxWords) {
      chunks.push({ text: current.join(' '), startIndex: consumed, count: current.length })
      consumed += current.length
      current = []
      currentWords = 0
    }
    current.push(s)
    currentWords += w
  }
  if (current.length) {
    chunks.push({ text: current.join(' '), startIndex: consumed, count: current.length })
  }
  return chunks
}

export class Speaker {
  constructor() {
    this.synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null
    this.voiceURI = null
    this.rate = 1
    this.pauseParagraphs = true
    this._speaking = false
  }

  get ready() {
    return !!this.synth
  }

  voices(lang = 'es') {
    if (!this.synth) return []
    return this.synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang))
  }

  setVoice(uri) {
    this.voiceURI = uri
  }

  setRate(rate) {
    this.rate = rate
  }

  get speaking() {
    return !!this.synth && (this.synth.speaking || this.synth.pending)
  }

  /**
   * Lee un texto en voz alta, por trozos encadenados.
   * @param {(index: number, sentences: string[]) => void} onSentence callback
   */
  speak(text, { onSentence = null } = {}) {
    if (!this.synth) return false
    this.stop()
    const sentences = String(text || '')
      .replace(/\s+/g, ' ')
      .replace(/([.!?;:])\s+/g, '$1\n')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    if (!sentences.length) return false

    const chunks = chunkSentences(sentences, 500)
    let index = 0
    const next = () => {
      if (index >= chunks.length) {
        this._speaking = false
        onSentence?.(-1, sentences)
        return
      }
      const chunk = chunks[index]
      index += 1
      const utter = new SpeechSynthesisUtterance(chunk.text)
      const voice = this.voices().find((v) => v.voiceURI === this.voiceURI)
      if (voice) {
        utter.voice = voice
        utter.lang = voice.lang
      } else {
        utter.lang = 'es-MX'
      }
      utter.rate = this.rate
      utter.onstart = () => onSentence?.(chunk.startIndex, sentences)
      utter.onend = () => {
        if (this.pauseParagraphs) setTimeout(() => next(), 200)
        else next()
      }
      utter.onerror = () => {
        this._speaking = false
      }
      this.synth.speak(utter)
    }
    this._speaking = true
    next()
    return true
  }

  pause() {
    this.synth?.pause()
  }

  resume() {
    this.synth?.resume()
  }

  stop() {
    try {
      this.synth?.cancel()
    } catch { /* sin soporte */ }
    this._speaking = false
  }
}
