// Pipeline que corre al guardar una nota (spec §5), versión ligera y síncrona:
// - etiquetas automáticas por YAKE (solo AGREGA, §6.2, nunca borra manuales)
// - enlaces [[wiki]] hacia títulos inexistentes → crear la nota destino (§6.1)

import { suggestTags } from './yake.js'
import { extractWikiLinks } from './sanitize.js'
import { normalizeText } from './tfidf.js'

/**
 * Etiquetas finales de una nota tras guardar: manuales + actuales + sugeridas
 * por YAKE (top tagsMax). Lo que el usuario quitó (blockedTags) no vuelve.
 */
export function mergedTags(note, { tagsMax = 10 } = {}) {
  const manual = note.manualTags || []
  const blocked = new Set(note.blockedTags || [])
  const current = (note.tags || []).filter((t) => !blocked.has(t))
  const auto = suggestTags(`${note.title || ''} ${note.body || ''}`, { top: tagsMax })
    .filter((t) => !blocked.has(t) && !manual.includes(t) && !current.includes(t))
  return [...new Set([...manual, ...current, ...auto])].slice(0, 20)
}

/** Verdadero si el usuario ya NO quiere que el pipeline vuelva a sugerirlo. */
export function isManualTag(note, tag) {
  return (note.manualTags || []).includes(tag)
}

/**
 * Títulos [[enlazados]] que aún no existen como notas (§6.1: al guardar se
 * crea una nota vacía con ese título). Devuelve títulos únicos en orden.
 */
export function missingWikiTargets(note, notes) {
  const existing = new Set(notes.map((n) => normalizeText(n.title)))
  const mine = new Set([normalizeText(note.title)])
  const out = []
  for (const title of extractWikiLinks(note.body || '')) {
    const key = normalizeText(title)
    if (!key || existing.has(key) || mine.has(key)) continue
    if (!out.some((t) => normalizeText(t) === key)) out.push(title)
  }
  return out
}
