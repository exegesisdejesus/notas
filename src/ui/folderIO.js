// Carpeta local del disco (§6.13): importar notas .md/.markdown/.txt desde una
// carpeta elegida por el usuario y escribir de vuelta (.md) con la File System
// Access API (Chrome/Edge/Opera). En Firefox/Safari la importación funciona en
// modo solo lectura vía <input webkitdirectory>. El "handle" de la carpeta
// queda guardado en IndexedDB para volver a usarla sin elegir de nuevo.

import { MAX_BODY, titleFromBody } from '../core/store.js'
import { slugify } from './export.js'

const NOTE_EXT = /\.(md|markdown|txt)$/i
const SKIP_DIRS = /^(\.git|node_modules|dist|\.obsidian|\.trash|\.svn|\.idea|\.vscode)$/i
const MAX_DEPTH = 8

const FS_DB = 'notas.fs.v1'
const FS_STORE = 'handles'
const FS_KEY = 'dir'

/** ¿El navegador soporta abrir y escribir carpetas (File System Access API)? */
export function fsSupported() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

/* ---------- persistencia del handle en IndexedDB ---------- */

function withFsDb(run) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FS_DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(FS_STORE)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      let result
      try {
        result = run(db.transaction(FS_STORE, 'readwrite').objectStore(FS_STORE))
      } catch (err) {
        db.close()
        return reject(err)
      }
      if (result && typeof result.onsuccess === 'function') {
        result.onsuccess = () => {
          db.close()
          resolve(result.result)
        }
        result.onerror = () => {
          db.close()
          reject(result.error)
        }
      } else {
        db.close()
        resolve(undefined)
      }
    }
  })
}

export async function saveFolderHandle(handle) {
  try {
    await withFsDb((st) => st.put(handle, FS_KEY))
  } catch {
    /* sin IndexedDB: la carpeta solo vive en esta sesión */
  }
}

export async function clearFolderHandle() {
  try {
    await withFsDb((st) => st.delete(FS_KEY))
  } catch {
    /* noop */
  }
}

export async function loadFolderHandle() {
  try {
    return (await withFsDb((st) => st.get(FS_KEY))) || null
  } catch {
    return null
  }
}

/* ---------- permisos ---------- */

export async function hasPermission(handle, mode = 'readwrite') {
  try {
    return (await handle.queryPermission({ mode })) === 'granted'
  } catch {
    return false
  }
}

/** Concede el permiso si falta; requiere gesto del usuario (clic). */
export async function ensurePermission(handle, mode = 'readwrite') {
  if (await hasPermission(handle, mode)) return true
  try {
    return (await handle.requestPermission({ mode })) === 'granted'
  } catch {
    return false
  }
}

/* ---------- selección de carpeta ---------- */

/** Abre el selector nativo de carpetas (Chrome/Edge). null si no hay soporte. */
export async function pickFolder() {
  if (!fsSupported()) return null
  const handle = await window.showDirectoryPicker({ id: 'notas-carpeta', mode: 'readwrite' })
  await saveFolderHandle(handle)
  return handle
}

/** Selector de carpeta de solo lectura (Firefox/Safari): devuelve File[]. */
export function pickFolderFallback() {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.webkitdirectory = true
    input.multiple = true
    input.style.display = 'none'
    input.addEventListener('change', () => {
      input.remove()
      resolve(input.files?.length ? [...input.files] : null)
    })
    input.addEventListener('cancel', () => {
      input.remove()
      resolve(null)
    })
    document.body.appendChild(input)
    input.click()
  })
}

/* ---------- importación ---------- */

export function titleFromFileName(name) {
  return String(name || '').replace(NOTE_EXT, '').trim().slice(0, 120) || 'Nota sin título'
}

function shouldSkipFile(file) {
  if (!NOTE_EXT.test(file.name) || file.name.startsWith('.')) return true
  const parts = (file.webkitRelativePath || file.name).split('/')
  return parts.slice(0, -1).some((p) => p.startsWith('.') || SKIP_DIRS.test(p))
}

/** Importa un lote de File (fallback webkitdirectory). */
export async function importFiles(files, { createNote, existing = [] } = {}) {
  let imported = 0
  let skipped = 0
  for (const file of files) {
    if (shouldSkipFile(file)) continue
    if (file.size > MAX_BODY) {
      skipped++
      continue
    }
    let text = ''
    try {
      text = await file.text()
    } catch {
      skipped++
      continue
    }
    const title = titleFromFileName(file.name)
    if (existing.some((n) => n.title === title && n.body === text)) {
      skipped++
      continue
    }
    await createNote({ title, body: text })
    existing.push({ title, body: text })
    imported++
  }
  return { imported, skipped }
}

/** Recorre la carpeta en profundidad y entrega solo archivos de nota. */
async function* walkNotes(dir, depth = 0) {
  if (depth > MAX_DEPTH) return
  for await (const entry of dir.values()) {
    if (entry.kind === 'directory') {
      if (!SKIP_DIRS.test(entry.name) && !entry.name.startsWith('.')) {
        yield* walkNotes(entry, depth + 1)
      }
    } else if (NOTE_EXT.test(entry.name) && !entry.name.startsWith('.')) {
      yield entry
    }
  }
}

/** Importa la carpeta completa (File System Access API). */
export async function importFolder(handle, { createNote, existing = [] } = {}) {
  let imported = 0
  let skipped = 0
  for await (const entry of walkNotes(handle)) {
    let text = ''
    try {
      const file = await entry.getFile()
      if (file.size > MAX_BODY) {
        skipped++
        continue
      }
      text = await file.text()
    } catch {
      skipped++
      continue
    }
    const title = titleFromFileName(entry.name)
    if (existing.some((n) => n.title === title && n.body === text)) {
      skipped++
      continue
    }
    await createNote({ title, body: text })
    existing.push({ title, body: text })
    imported++
  }
  return { imported, skipped }
}

/* ---------- escritura de vuelta ---------- */

/**
 * Escribe (o actualiza) la nota como <título>.md dentro de la carpeta.
 * Si el cuerpo no empieza con el título, se antepone "# título" para que el
 * archivo .md sea fiel a la nota.
 */
export async function writeNoteToFolder(handle, note) {
  const title = String(note.title || 'nota').trim() || 'nota'
  const body = String(note.body || '')
  const content = titleFromBody(body) === title ? body : `# ${title}\n\n${body}`
  const name = `${slugify(title)}.md`
  const fileHandle = await handle.getFileHandle(name, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(content)
  await writable.close()
  return name
}
