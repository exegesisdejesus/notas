// db.js — ÚNICO módulo que accede a IndexedDB (regla §7 del spec).
// Base "notas-db" v1 con stores: notes (id), settings (key), templates (id).
// Si IndexedDB no está disponible (o falla), todo se degrada a localStorage
// o a memoria, sin romper la app.

const DB_NAME = 'notas-db'
const DB_VERSION = 1
const LS_SETTINGS = 'notas.settings.v1'
const LS_TEMPLATES = 'notas.templates.v1'

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function txToPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

/** Abre la base (o null si IndexedDB no existe / está bloqueada). */
async function openDatabase() {
  if (typeof indexedDB === 'undefined' || !indexedDB) return null
  try {
    return await new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' })
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' })
        if (!db.objectStoreNames.contains('templates')) db.createObjectStore('templates', { keyPath: 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new Error('IndexedDB bloqueada por otra pestaña'))
    })
  } catch {
    return null
  }
}

/* ================= backend de notas para NoteStore ================= */

export class IdbNotesBackend {
  #db = null
  #notes = []

  /** Abre la base y precarga las notas; null si IndexedDB no se puede usar. */
  static async load() {
    const db = await openDatabase()
    if (!db) return null
    const be = new IdbNotesBackend()
    be.#db = db
    try {
      be.#notes = await reqToPromise(db.transaction('notes').objectStore('notes').getAll())
    } catch {
      be.#notes = []
    }
    return be
  }

  loadSync() {
    return this.#notes
  }

  /** Escritura diferencial: solo guarda lo que cambió y borra lo que desapareció. */
  async persist(notes) {
    const prev = new Map(this.#notes.map((n) => [n.id, n]))
    const next = new Map(notes.map((n) => [n.id, n]))
    const tx = this.#db.transaction('notes', 'readwrite')
    const os = tx.objectStore('notes')
    for (const [id, n] of next) {
      if (prev.get(id) !== n) os.put(n)
    }
    for (const id of prev.keys()) {
      if (!next.has(id)) os.delete(id)
    }
    await txToPromise(tx)
    this.#notes = notes
  }
}

/* ================= ajustes (persistencia instantánea) ================= */

function safeParse(s, fallback) {
  try {
    return JSON.parse(s) ?? fallback
  } catch {
    return fallback
  }
}

function lsGet(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function lsSet(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch { /* sin espacio */ }
}

export class SettingsRepo {
  #db = null
  #data = {}
  #listeners = new Set()

  static async load() {
    const repo = new SettingsRepo()
    repo.#db = await openDatabase()
    if (repo.#db) {
      try {
        const rows = await reqToPromise(repo.#db.transaction('settings').objectStore('settings').getAll())
        for (const row of rows) repo.#data[row.key] = row.value
        return repo
      } catch { /* sigue con localStorage */ }
    }
    repo.#data = safeParse(lsGet(LS_SETTINGS), {})
    return repo
  }

  all() {
    return { ...this.#data }
  }

  get(key, fallback = null) {
    return key in this.#data ? this.#data[key] : fallback
  }

  onChange(cb) {
    this.#listeners.add(cb)
    return () => this.#listeners.delete(cb)
  }

  #emit() {
    for (const cb of [...this.#listeners]) {
      try {
        cb(this.#data)
      } catch { /* un oyente roto no rompe la app */ }
    }
  }

  /** Persiste un ajuste al instante (§6.12: sin botón "Guardar"). */
  async set(key, value) {
    this.#data[key] = value
    if (this.#db) {
      try {
        const tx = this.#db.transaction('settings', 'readwrite')
        tx.objectStore('settings').put({ key, value })
        await txToPromise(tx)
      } catch { /* sin espacio: queda en memoria */ }
    } else {
      lsSet(LS_SETTINGS, JSON.stringify(this.#data))
    }
    this.#emit()
  }

  async reset(defaults) {
    this.#data = { ...defaults }
    if (this.#db) {
      try {
        const tx = this.#db.transaction('settings', 'readwrite')
        const os = tx.objectStore('settings')
        os.clear()
        for (const [key, value] of Object.entries(this.#data)) os.put({ key, value })
        await txToPromise(tx)
      } catch { /* memoria */ }
    } else {
      lsSet(LS_SETTINGS, JSON.stringify(this.#data))
    }
    this.#emit()
  }
}

/* ============ plantillas de exportación personalizadas (§6.11) ============ */

export class TemplatesRepo {
  #db = null
  #items = []

  static async load() {
    const repo = new TemplatesRepo()
    repo.#db = await openDatabase()
    if (repo.#db) {
      try {
        repo.#items = await reqToPromise(repo.#db.transaction('templates').objectStore('templates').getAll())
        return repo
      } catch { /* sigue con localStorage */ }
    }
    repo.#items = safeParse(lsGet(LS_TEMPLATES), [])
    return repo
  }

  list() {
    return this.#items.map((t) => ({ ...t }))
  }

  get(id) {
    const t = this.#items.find((x) => x.id === id)
    return t ? { ...t } : null
  }

  async save({ id, name, html }) {
    const clean = {
      id: String(id || `tpl-${Date.now().toString(36)}`),
      name: String(name || 'Plantilla sin nombre').slice(0, 80),
      html: String(html || '').slice(0, 200_000),
      updatedAt: Date.now()
    }
    const i = this.#items.findIndex((t) => t.id === clean.id)
    if (i >= 0) this.#items[i] = clean
    else this.#items.push(clean)
    await this.#flush()
    return clean
  }

  async remove(id) {
    this.#items = this.#items.filter((t) => t.id !== id)
    await this.#flush()
  }

  async #flush() {
    if (this.#db) {
      try {
        const tx = this.#db.transaction('templates', 'readwrite')
        const os = tx.objectStore('templates')
        os.clear()
        for (const t of this.#items) os.put(t)
        await txToPromise(tx)
      } catch { /* memoria */ }
    } else {
      lsSet(LS_TEMPLATES, JSON.stringify(this.#items))
    }
  }
}

/** Tamaño aproximado de los datos, en MB (para Ajustes → Datos). */
export async function estimateDbSize(extraBytes = 0) {
  try {
    if (navigator.storage?.estimate) {
      const { usage } = await navigator.storage.estimate()
      if (Number.isFinite(usage)) return (usage / 1048576).toFixed(2)
    }
  } catch { /* sin permiso */ }
  let total = extraBytes
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      total += (localStorage.getItem(k) || '').length
    }
  } catch { /* sin localStorage */ }
  return (total / 1048576).toFixed(2)
}
