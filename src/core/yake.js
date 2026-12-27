// YAKE simplificado, basado en las cinco características del paper:
// R. Campos, V. Mangarute, P. Pasti (2018), "A Text Feature Based Approach
// to the Language Independent Keyword Extraction Problem".
//
// Características implementadas:
//   TF  — frecuencia del término
//   D   — proporción de frases distintas que contienen el término
//   a   — uso de mayúsculas fuera de posición inicial (sustantivos propios)
//   MR  — posición media de las FRASES del documento donde aparece el término
//         (temprano = relevante, como en el paper: no el desplazamiento de
//         palabra dentro de la línea, que sobrevalora encabezados y listas)
//   TR  — co-ocurrencia con términos vecinos distintos (relacionamiento)
//
// Puntuación final: MENOR puntuación = palabra clave MÁS relevante.

export const STOPWORDS = new Set(
  `de la que el en y a los del se las por un para con no una su al lo como
   más mas pero sus le ya o este sí si porque esta entre cuando muy sin
   sobre también tambien me hasta hay donde quien desde todo nos durante
   todos uno les ni contra otros ese eso ante ellos e esto mí mi antes
   algunos qué que unos yo otro otras otra él tanto esa estos mucho
   quienes nada muchos cual poco ella estar estas algunas algo nosotros
   vosotras vosotros os mío mía tuyo tuya suyo suya era eran ser soy eres
   es somos son fue fueron será seran están estan está estoy estás estan
   estaba estaban sería serian the of and to in for with on at by from
   this that it as an be been being have has had do does did not but or
   if then than so we you they he she i my your our their his her its
   was were is are about into over under out up down off again further
   gramo gramos kilo kilos litro litros taza tazas cucharada cucharadas
   cucharadita cucharaditas pizca pizcas libra libras onza onzas medio media`
    .split(/\s+/)
    .filter(Boolean)
)

/** Divide un texto en frases (aproximación: separadores . ! ? ; : y saltos). */
export function splitSentences(text) {
  return String(text || '')
    .split(/\n+|[.!?;:]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Tokeniza en palabras (unicode), en minúsculas. */
export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || []
}

function isUpperAtStart(raw, index) {
  if (index === 0) return false
  if (/^[A-ZÁÉÍÓÚÜÑ]/u.test(raw)) return true
  return raw.length > 1 && raw === raw.toUpperCase() && /[A-ZÁÉÍÓÚÜÑ]/u.test(raw)
}

/**
 * Extrae palabras clave de un texto.
 * @returns {{term: string, score: number}[]} ordenadas de más a menos relevante
 */
export function extractKeywords(text, { top = 8, minLen = 3, ngrams = true } = {}) {
  const sentences = splitSentences(text)
  if (!sentences.length) return []

  const stats = new Map()
  const wordsBySentence = []
  const WINDOW = 10

  sentences.forEach((sent, si) => {
    const raw = sent.match(/[\p{L}\p{N}]+/gu) || []
    wordsBySentence.push(raw)
    raw.forEach((w, i) => {
      const t = w.toLowerCase()
      let st = stats.get(t)
      if (!st) {
        st = { tf: 0, sents: new Set(), up: 0, positions: [], left: new Set(), right: new Set(), forms: new Map() }
        stats.set(t, st)
      }
      st.tf += 1
      st.sents.add(si)
      st.forms.set(w, (st.forms.get(w) || 0) + 1)
      if (isUpperAtStart(w, i)) st.up += 1
      st.positions.push(si + 1)
      for (let j = Math.max(0, i - WINDOW); j < i; j++) st.left.add(raw[j].toLowerCase())
      for (let j = i + 1; j <= Math.min(raw.length - 1, i + WINDOW); j++) st.right.add(raw[j].toLowerCase())
    })
  })

  let maxTF = 0
  let maxCoL = 0
  let maxCoR = 0
  stats.forEach((s) => {
    if (s.tf > maxTF) maxTF = s.tf
    if (s.left.size > maxCoL) maxCoL = s.left.size
    if (s.right.size > maxCoR) maxCoR = s.right.size
  })

  const scored = new Map()
  const nSents = sentences.length

  stats.forEach((st, term) => {
    if (term.length < minLen || STOPWORDS.has(term) || /^\d+$/.test(term)) return
    // forma de presentación: la más frecuente (empate → la capitalizada)
    const display = [...st.forms.entries()].sort(
      (a, b) => b[1] - a[1] || (/^[A-ZÁÉÍÓÚÜÑ]/u.test(b[0]) ? 1 : -1)
    )[0][0]
    const a = st.up / st.tf
    const MR = st.positions.reduce((x, y) => x + y, 0) / st.positions.length
    const TFn = st.tf / (maxTF || 1)
    const D = st.sents.size / nSents
    const TR = (st.left.size / (maxCoL || 1)) * 0.5 + (st.right.size / (maxCoR || 1)) * 0.5
    const score = (MR * (1 + TR)) / (TFn * (1 + D) * (1 + 3 * a))
    scored.set(term, { score, display })
  })

  // n-grams de 1 a 3 (spec §5.2): un bigrama/trigrama solo se forma con
  // palabras adyacentes que ya son candidatas (las stopwords lo impiden).
  if (ngrams) {
    for (const raw of wordsBySentence) {
      for (let i = 0; i + 1 < raw.length; i++) {
        const w1 = raw[i].toLowerCase()
        const w2 = raw[i + 1].toLowerCase()
        if (scored.has(w1) && scored.has(w2)) {
          const term = `${raw[i]} ${raw[i + 1]}`
          scored.set(term, { score: Math.sqrt(scored.get(w1).score * scored.get(w2).score) * 1.05, display: term })
        }
        if (i + 2 < raw.length) {
          const w3 = raw[i + 2].toLowerCase()
          if (scored.has(w1) && scored.has(w2) && scored.has(w3)) {
            const term = `${raw[i]} ${raw[i + 1]} ${raw[i + 2]}`
            const geo = Math.cbrt(scored.get(w1).score * scored.get(w2).score * scored.get(w3).score)
            scored.set(term, { score: geo * 1.02, display: term })
          }
        }
      }
    }
  }

  const list = [...scored.entries()]
    .map(([term, { score, display }]) => ({ term: display, score }))
    .sort((x, y) => x.score - y.score)

  // Selección voraz de mejor a peor, sin redundancias:
  // un bigrama se omite si sus partes ya ganaron; un unigrama se omite
  // si ya está contenido en un bigrama seleccionado.
  const out = []
  for (const item of list) {
    if (out.length >= top) break
    const parts = item.term.toLowerCase().split(' ')
    if (parts.length === 1) {
      if (out.some((o) => o.term.toLowerCase().split(' ').includes(parts[0]))) continue
    } else {
      if (out.some((o) => o.term.toLowerCase().split(' ').some((w) => parts.includes(w)))) continue
    }
    out.push(item)
  }
  return out
}

/** Sugerencia de etiquetas a partir del texto (minúsculas, únicas). */
export function suggestTags(text, { top = 4 } = {}) {
  const seen = new Set()
  const out = []
  for (const k of extractKeywords(text, { top: top * 3 })) {
    const tag = k.term.toLowerCase()
    if (seen.has(tag)) continue
    seen.add(tag)
    out.push(tag)
    if (out.length >= top) break
  }
  return out
}
