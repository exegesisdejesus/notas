// TF-IDF + similitud coseno para descubrir notas relacionadas automáticamente.
// El título de la nota se pondera x3 para dar más peso a su contenido temático.

import { tokenize, STOPWORDS } from './yake.js'

/** Quita diacríticos y pasa a minúsculas ("más" -> "mas"). */
export function normalizeText(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** Términos significativos de una nota (sin stopwords, sin números puros). */
export function docTokens(note) {
  const raw = `${note.title || ''} ${note.title || ''} ${note.title || ''} ${note.body || ''}`
  return tokenize(normalizeText(raw)).filter(
    (w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w)
  )
}

/**
 * Construye el modelo del corpus: un vector TF-IDF normalizado (unitario)
 * por nota, listo para comparar con coseno.
 */
export function buildModel(notes) {
  const docs = new Map()
  const df = new Map()
  for (const n of notes) {
    const tf = new Map()
    for (const t of docTokens(n)) tf.set(t, (tf.get(t) || 0) + 1)
    docs.set(n.id, tf)
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1)
  }
  const N = notes.length || 1
  const idf = new Map()
  for (const [t, d] of df) idf.set(t, Math.log((N + 1) / (d + 1)) + 1)

  const vectors = new Map()
  for (const [id, tf] of docs) {
    const v = new Map()
    let norm = 0
    for (const [t, f] of tf) {
      const w = (1 + Math.log(f)) * (idf.get(t) || 0)
      v.set(t, w)
      norm += w * w
    }
    norm = Math.sqrt(norm) || 1
    for (const [t, w] of v) v.set(t, w / norm)
    vectors.set(id, v)
  }
  return { notes, vectors, idf }
}

/** Similitud coseno entre dos vectores dispersos. */
export function cosine(a, b) {
  if (!a || !b) return 0
  if (a.size > b.size) [a, b] = [b, a]
  let s = 0
  for (const [t, w] of a) {
    const u = b.get(t)
    if (u) s += w * u
  }
  return s
}

/** Términos en común con más peso combinado (para el panel "Relacionadas"). */
function sharedTerms(a, b, model, max = 6) {
  if (!a || !b) return []
  const [small, big] = a.size <= b.size ? [a, b] : [b, a]
  const rows = []
  for (const [t, w] of small) {
    const u = big.get(t)
    if (u) rows.push({ term: t, weight: w * u })
  }
  rows.sort((x, y) => y.weight - x.weight)
  return rows.slice(0, max).map((r) => r.term)
}

/** Notas más relacionadas con noteId según TF-IDF. */
export function relatedNotes(model, noteId, { min = 0.05, max = 3 } = {}) {
  const v = model.vectors.get(noteId)
  if (!v) return []
  return model.notes
    .filter((n) => n.id !== noteId)
    .map((n) => ({
      id: n.id,
      title: n.title,
      sim: cosine(v, model.vectors.get(n.id)),
      sharedTerms: sharedTerms(v, model.vectors.get(n.id), model)
    }))
    .filter((r) => r.sim >= min)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, max)
}

/** Todos los pares de notas con similitud >= min (para las aristas del grafo). */
export function allPairs(model, { min = 0.05 } = {}) {
  const out = []
  const list = model.notes
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const sim = cosine(model.vectors.get(list[i].id), model.vectors.get(list[j].id))
      if (sim >= min) out.push({ source: list[i].id, target: list[j].id, sim })
    }
  }
  return out
}
