// Traductor ligero ES<->EN 100% local (diccionario + frases + morfología
// básica de plural). Es la alternativa integrada al modelo M2M100 del spec
// (unos 300 MB), que no es viable en un entorno sin conexión: se mantiene
// el botón de traducir funcionando siempre, sin descargas.
// Las palabras desconocidas se conservan tal cual.

import { DICT_ES_EN, PHRASES_ES_EN, DICT_EN_ES, PHRASES_EN_ES } from '../lib/dictionary.js'
import { normalizeText } from './tfidf.js'

// índice sin acentos -> término ES original
const ES_INDEX = (() => {
  const m = new Map()
  for (const es of Object.keys(DICT_ES_EN)) {
    const k = normalizeText(es)
    if (!m.has(k)) m.set(k, es)
  }
  return m
})()

const EN_INDEX = (() => {
  const m = new Map()
  for (const en of DICT_EN_ES.keys()) m.set(normalizeText(en), en)
  return m
})()

function lookup(word, dict, index) {
  const key = normalizeText(word)
  const direct = dict.get(key) ?? null
  if (direct) return direct
  const original = index.get(key)
  if (original) return dict.get(normalizeText(original)) ?? null
  return null
}

const ES_DICT = new Map(Object.entries(DICT_ES_EN))
const EN_DICT = DICT_EN_ES

// plural/singular español: chiles -> chile; ciudades -> ciudad
const ES_PLURAL_RULES = [
  [/^(\w+)ces$/, '$1z'],
  [/^(\w+)es$/, '$1'],
  [/^(\w+)s$/, '$1']
]

function lookupEs(word) {
  let hit = lookup(word, ES_DICT, ES_INDEX)
  if (hit) return hit
  for (const [re, repl] of ES_PLURAL_RULES) {
    if (re.test(word)) {
      const stem = word.replace(re, repl)
      if (stem.length >= 3) {
        hit = lookup(stem, ES_DICT, ES_INDEX)
        if (hit) return hit
      }
    }
  }
  return null
}

function matchCase(original, translated) {
  if (!translated) return translated
  if (original === original.toUpperCase() && original.length > 1 && /[A-Z]/.test(original)) {
    return translated.toUpperCase()
  }
  if (/^[ÁÉÍÓÚÜÑA-Z]/u.test(original)) {
    return translated[0].toUpperCase() + translated.slice(1)
  }
  return translated
}

function sortPhrases(phrases) {
  return [...phrases].sort((a, b) => b[0].split(/\s+/).length - a[0].split(/\s+/).length)
}

/**
 * Traduce un texto entre español e inglés.
 * @param {string} text
 * @param {'es-en'|'en-es'} dir
 */
export function translate(text, dir = 'es-en') {
  if (!text) return ''
  const esToEn = dir === 'es-en'
  const phrases = sortPhrases(esToEn ? PHRASES_ES_EN : PHRASES_EN_ES)
  const dict = esToEn ? { get: (w) => lookupEs(w) } : { get: (w) => lookup(w, EN_DICT, EN_INDEX) }

  // 1) proteger fragmentos no traducibles: [[wiki]], urls, markdown, etiquetas
  const protectedSegs = []
  let work = String(text).replace(
    /(\[\[[^\]]*\]\]|https?:\/\/\S+|www\.\S+|<[!\/a-z][^>]*>|`[^`]*`|\*\*|\*|__|_|~~|#+)/gi,
    (m) => {
      protectedSegs.push(m)
      return `\u0000${protectedSegs.length - 1}\u0000`
    }
  )

  // 2) frases
  for (const [from, to] of phrases) {
    const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`(^|[^\\p{L}])(${esc})(?=[^\\p{L}]|$)`, 'giu')
    work = work.replace(re, (full, pre, matched) => {
      const isCap = /^[A-ZÁÉÍÓÚÜÑ]/u.test(matched)
      return pre + (isCap ? to[0].toUpperCase() + to.slice(1) : to)
    })
  }

  // 3) palabra por palabra
  work = work.replace(/([\p{L}\u00C0-\u024F']+)/gu, (word) => {
    const hit = dict.get(normalizeText(word)) ?? dict.get(word)
    if (!hit) return word
    return matchCase(word, hit)
  })

  // 4) signos propios del español
  if (esToEn) work = work.replace(/[¿¡]/g, '')

  // 5) restaurar protegidos
  work = work.replace(/\u0000(\d+)\u0000/g, (_, i) => protectedSegs[Number(i)] ?? '')
  return work
}

/** ¿Hay traducción disponible para alguna palabra del texto? */
export function canTranslate(text, dir = 'es-en') {
  const words = String(text || '').toLowerCase().match(/[\p{L}]+/gu) || []
  return words.some((w) => translate(w, dir) !== w)
}
