// Almacén de notas local-first. Persistencia: IndexedDB (vía db.js, el único
// módulo que la toca) con degradación automática a localStorage/memoria.
// Toda mutación pasa por una cola: nunca se cruzan escrituras (anti-carrera).

import { IdbNotesBackend } from './db.js'

const KEY = 'notas.data.v1'
export const MAX_BODY = 5_000_000
export const MAX_TITLE = 300

/** Storage en memoria (para pruebas y entornos sin localStorage). */
export class MemoryStorage {
  #m = new Map()
  getItem(k) { return this.#m.has(k) ? this.#m.get(k) : null }
  setItem(k, v) { this.#m.set(k, String(v)) }
  removeItem(k) { this.#m.delete(k) }
  key(i) { return [...this.#m.keys()][i] ?? null }
  get length() { return this.#m.size }
}

export function createStorage() {
  try {
    const t = '__notas_test__'
    globalThis.localStorage?.setItem(t, '1')
    globalThis.localStorage?.removeItem(t)
    return globalThis.localStorage
  } catch {
    return new MemoryStorage()
  }
}

export function uid() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  )
}

export function wordCount(text) {
  const m = String(text || '').match(/[\p{L}\p{N}]+/gu)
  return m ? m.length : 0
}

/**
 * Título automático (§6.1): la primera línea con texto del cuerpo se convierte
 * en el nombre de la nota al autoguardar. Limpia marcas Markdown (encabezados,
 * listas, citas, énfasis) y resuelve enlaces [[wiki]], con límite de longitud.
 * Devuelve '' si el cuerpo no tiene texto (así se conserva el título actual).
 */
export function titleFromBody(body, { max = 120 } = {}) {
  const line = String(body || '')
    .split(/\r?\n/)
    .find((l) => l.trim().length > 0)
  if (line == null) return ''
  return (
    line
      .replace(/^\s{0,3}#{1,6}\s+/, '') // encabezados
      .replace(/^\s{0,3}>\s?/, '') // cita
      .replace(/^\s{0,3}[-*+]\s+/, '') // lista
      .replace(/^\s{0,3}\d+[.)]\s+/, '') // lista numerada
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2') // [[destino|alias]]
      .replace(/\[\[([^\]]+)\]\]/g, '$1') // [[destino]]
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // [texto](url)
      .replace(/[*_`~]+/g, '') // énfasis y código
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max)
  )
}

function stringList(v, max) {
  return Array.isArray(v) ? [...new Set(v.map(String).filter(Boolean))].slice(0, max) : []
}

function sanitizeNote(n) {
  return {
    id: String(n.id || uid()),
    title: (typeof n.title === 'string' ? n.title : 'Nota sin título').slice(0, MAX_TITLE) || 'Nota sin título',
    body: typeof n.body === 'string' ? n.body.slice(0, MAX_BODY) : '',
    tags: stringList(n.tags, 20),
    manualTags: stringList(n.manualTags, 30),
    blockedTags: stringList(n.blockedTags, 30),
    category: typeof n.category === 'string' ? n.category.slice(0, 60) : null,
    subcategory: null,
    template: typeof n.template === 'string' ? n.template : null,
    createdAt: Number.isFinite(n.createdAt) ? n.createdAt : Date.now(),
    updatedAt: Number.isFinite(n.updatedAt) ? n.updatedAt : Date.now(),
    version: Number.isFinite(n.version) ? n.version : 1
  }
}

function sanitizeList(arr) {
  return arr
    .filter((n) => n && typeof n === 'object' && typeof n.id === 'string')
    .map(sanitizeNote)
}

/** Backend síncrono sobre localStorage/memoria (compatible con las pruebas). */
class StorageBackend {
  constructor(storage) {
    this.storage = storage
  }
  loadSync() {
    try {
      return sanitizeList(JSON.parse(this.storage.getItem(KEY) || '[]'))
    } catch {
      return []
    }
  }
  async persist(notes) {
    this.storage.setItem(KEY, JSON.stringify(notes))
  }
}

function isStorageLike(x) {
  return !!x && typeof x.getItem === 'function'
}

export class NoteStore {
  #backend
  #notes = []
  #queue = Promise.resolve()
  #listeners = new Set()

  constructor(backend = createStorage()) {
    this.#backend = isStorageLike(backend) ? new StorageBackend(backend) : backend
    this.#notes = this.#backend.loadSync()
    if (typeof window !== 'undefined' && isStorageLike(backend) && backend === globalThis.localStorage) {
      // sincronización entre pestañas cuando la persistencia es localStorage
      window.addEventListener('storage', (e) => {
        if (e.key === null || e.key === KEY) this.reload()
      })
    }
  }

  /** Abre el almacén preferido del navegador: IndexedDB → localStorage → memoria. */
  static async open() {
    const idb = await IdbNotesBackend.load()
    return new NoteStore(idb ?? createStorage())
  }

  /** ¿Se persistió con IndexedDB? (para el mensaje de Ajustes → Datos) */
  get usesIndexedDB() {
    return this.#backend instanceof IdbNotesBackend
  }

  #persist() {
    return this.#backend.persist(this.#notes)
  }

  // Toda mutación pasa por una cola: nunca se cruzan escrituras (anti-carrera).
  #commit(mutator) {
    const run = async () => {
      try {
        mutator()
      } finally {
        try {
          await this.#persist()
        } catch { /* cuota llena: el estado en memoria sobrevive */ }
      }
    }
    this.#queue = this.#queue.then(run, run)
    this.#queue.then(() => this.#emit()).catch(() => {})
    return this.#queue
  }

  #emit() {
    for (const cb of [...this.#listeners]) {
      try {
        cb(this.#notes)
      } catch { /* un observador roto no debe romper la app */ }
    }
  }

  /** Recarga desde el almacenamiento (útil al sincronizar entre pestañas). */
  reload() {
    this.#notes = this.#backend.loadSync()
    this.#emit()
  }

  onChange(cb) {
    this.#listeners.add(cb)
    return () => this.#listeners.delete(cb)
  }

  /** Resumen de todas las notas, las más recientes primero. */
  list() {
    return this.#notes
      .map((n, i) => ({ n, i }))
      .sort((a, b) => b.n.updatedAt - a.n.updatedAt || b.i - a.i)
      .map(({ n }) => ({
        id: n.id,
        title: n.title,
        category: n.category,
        snippet: n.body
          .replace(/[#>*_`\[\]()>|-]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 130),
        tags: [...n.tags],
        updatedAt: n.updatedAt,
        wordCount: wordCount(n.body)
      }))
  }

  /** Copia de una nota (o null). */
  get(id) {
    const n = this.#notes.find((x) => x.id === id)
    return n
      ? { ...n, tags: [...n.tags], manualTags: [...n.manualTags], blockedTags: [...n.blockedTags] }
      : null
  }

  count() {
    return this.#notes.length
  }

  create({ title = 'Nota sin título', body = '', tags = [], template = null } = {}) {
    const note = sanitizeNote({
      title, body, tags, template,
      createdAt: Date.now(), version: 1
    })
    note.updatedAt = note.createdAt
    return new Promise((resolve) => {
      this.#commit(() => {
        this.#notes.push(note)
      }).then(() => resolve(this.get(note.id)))
    })
  }

  /** Actualiza campos de una nota; devuelve la nota actualizada o null. */
  update(id, patch = {}) {
    return new Promise((resolve) => {
      this.#commit(() => {
        const n = this.#notes.find((x) => x.id === id)
        if (!n) return
        if ('title' in patch) {
          n.title = String(patch.title).slice(0, MAX_TITLE).trim() || 'Nota sin título'
        }
        if ('body' in patch) n.body = String(patch.body).slice(0, MAX_BODY)
        if ('tags' in patch) n.tags = stringList(patch.tags, 20)
        if ('manualTags' in patch) n.manualTags = stringList(patch.manualTags, 30)
        if ('blockedTags' in patch) n.blockedTags = stringList(patch.blockedTags, 30)
        if ('category' in patch) n.category = typeof patch.category === 'string' ? patch.category.slice(0, 60) : null
        if ('template' in patch) n.template = patch.template
        n.updatedAt = Date.now()
        n.version += 1
      }).then(() => resolve(this.get(id)))
    })
  }

  /** Elimina una nota; true si existía. */
  remove(id) {
    return new Promise((resolve) => {
      const existed = this.#notes.some((n) => n.id === id)
      this.#commit(() => {
        this.#notes = this.#notes.filter((n) => n.id !== id)
      }).then(() => resolve(existed))
    })
  }

  /** Borra todas las notas. */
  clear() {
    return new Promise((resolve) => {
      this.#commit(() => {
        this.#notes = []
      }).then(() => resolve(true))
    })
  }

  /** Respaldo completo en JSON. */
  exportAll() {
    return JSON.stringify(
      { app: 'notas', version: 1, exportedAt: new Date().toISOString(), notes: this.#notes },
      null,
      2
    )
  }

  /**
   * Importa notas de un respaldo ('merge' conserva las actuales; 'replace' las sustituye).
   * @returns {Promise<number>} cantidad de notas importadas
   * @throws {Error} si el JSON no tiene el formato esperado
   */
  importAll(json, { mode = 'merge' } = {}) {
    let data
    try {
      data = typeof json === 'string' ? JSON.parse(json) : json
    } catch {
      return Promise.reject(new Error('JSON inválido: no se pudo analizar'))
    }
    const incoming = Array.isArray(data?.notes) ? data.notes : Array.isArray(data) ? data : null
    if (!incoming) return Promise.reject(new Error('Formato no reconocido: se esperaba { notes: [...] }'))
    const clean = incoming
      .filter((n) => n && typeof n === 'object' && (typeof n.body === 'string' || typeof n.title === 'string'))
      .map((n) => sanitizeNote(n))
    return new Promise((resolve) => {
      this.#commit(() => {
        if (mode === 'replace') this.#notes = []
        for (const n of clean) {
          const clash = this.#notes.some((x) => x.id === n.id)
          this.#notes.push(clash ? { ...n, id: uid() } : n)
        }
      }).then(() => resolve(clean.length))
    })
  }
}

/** Si el almacén está vacío, crea las notas de ejemplo (solo primera ejecución). */
export async function ensureSeeded(store, seedNotes) {
  if (store.count() > 0) return false
  for (const s of seedNotes) {
    await store.create({ title: s.title, body: s.body, tags: s.tags, template: s.template })
  }
  return true
}
