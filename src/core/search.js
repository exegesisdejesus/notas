// Búsqueda de texto completo con FlexSearch, insensible a mayúsculas y
// acentos (§6.5). El índice cubre título (×3), cuerpo y etiquetas.
// Los resultados incluyen un fragmento con <mark> seguro (escapado antes).

import { Index } from 'flexsearch'
import { normalizeText } from './tfidf.js'
import { escapeHtml } from './sanitize.js'

export class NoteSearch {
  #options
  #fields = { inTags: true, inBody: true }
  #docs = new Map()
  #idx

  constructor(options) {
    this.#options = { tokenize: 'forward', resolution: 9, ...options }
    this.#idx = new Index(this.#options)
  }

  /** Reconstruye el índice desde cero (con qué campos indexar). */
  rebuild(notes, { inTags = this.#fields.inTags, inBody = this.#fields.inBody } = {}) {
    this.#fields = { inTags, inBody }
    this.#docs.clear()
    this.#idx = new Index(this.#options)
    for (const n of notes) this.add(n)
  }

  /** Añade o actualiza una nota (el título se repite x3 para darle peso). */
  add(note) {
    this.#docs.set(note.id, {
      id: note.id,
      title: note.title || '',
      body: note.body || '',
      tags: [...(note.tags || [])]
    })
    const parts = [note.title, note.title, note.title]
    if (this.#fields.inBody) parts.push(note.body || '')
    if (this.#fields.inTags) parts.push((note.tags || []).join(' '))
    this.#idx.add(note.id, normalizeText(parts.join(' ')))
  }

  remove(id) {
    try {
      this.#idx.remove(id)
    } catch { /* id inexistente */ }
    this.#docs.delete(id)
  }

  /**
   * Busca y devuelve {id, title, snippet} ordenados por relevancia.
   * `suggest: true` activa la coincidencia aproximada (distance ~2).
   */
  async query(q, { limit = 15, suggest = true } = {}) {
    const term = normalizeText(q).trim()
    if (!term) return []
    const res = await this.#idx.search(term, { limit, suggest })
    const ids = (Array.isArray(res) ? res : res?.result || []).map(String)
    const out = []
    for (const id of ids) {
      const doc = this.#docs.get(id)
      if (!doc) continue
      out.push({ id, title: doc.title, snippet: makeSnippet(doc.body, q) })
    }
    return out
  }
}

/** Fragmento alrededor del primer hallazgo, con <mark> (escape + resaltado). */
export function makeSnippet(body, q, radius = 60) {
  const text = String(body || '').replace(/\s+/g, ' ').trim()
  if (!text) return ''
  const norm = normalizeText(text)
  const terms = [...new Set(normalizeText(q).split(/\s+/).filter(Boolean))]
  let pos = -1
  let len = 0
  for (const t of terms) {
    const p = norm.indexOf(t)
    if (p >= 0 && (pos < 0 || p < pos)) {
      pos = p
      len = t.length
    }
  }
  let start = 0
  let end = Math.min(text.length, radius * 2)
  if (pos >= 0) {
    start = Math.max(0, pos - radius)
    end = Math.min(text.length, pos + len + radius)
  }
  const snippet =
    (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '')
  return highlightTerms(snippet, terms)
}

/** Marca los términos SIN permitir inyección: primero escapa, luego marca. */
export function highlightTerms(snippet, terms) {
  const set = new Set(terms.map(normalizeText).filter(Boolean))
  return snippet
    .split(/([\p{L}\p{N}]+)/u)
    .map((part) => {
      if (/^[\p{L}\p{N}]+$/u.test(part) && set.has(normalizeText(part))) {
        return `<mark>${escapeHtml(part)}</mark>`
      }
      return escapeHtml(part)
    })
    .join('')
}
