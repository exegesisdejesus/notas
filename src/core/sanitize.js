// Render de Markdown -> HTML seguro. Todo HTML pasa por DOMPurify.
// Los enlaces [[Título de nota]] se convierten en enlaces internos #nota:…

import { marked } from 'marked'
import DOMPurify from 'dompurify'

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ))
}

/** [[Nota]] y [[Nota|alias]] -> [texto](#nota:Nota) para que marked lo convierta en enlace. */
export function wikiToMarkdown(md) {
  return String(md || '')
    .replace(/\[\[([^\]\n|]+)\|([^\]\n]+)\]\]/g, (_, t, alias) => {
      const title = t.trim()
      return `[${alias.trim()}](#nota:${encodeURIComponent(title)})`
    })
    .replace(/\[\[([^\]\n|]+)\]\]/g, (_, t) => {
      const title = t.trim()
      return `[${title}](#nota:${encodeURIComponent(title)})`
    })
}

/** Títulos referenciados con [[...]] en un texto (únicos, en orden). */
export function extractWikiLinks(md) {
  const out = []
  for (const m of String(md || '').matchAll(/\[\[([^\]\n]+?)(?:\|[^\]\n]*)?\]\]/g)) {
    const t = m[1].trim()
    if (t && !out.includes(t)) out.push(t)
  }
  return out
}

/** Markdown -> HTML seguro (sin scripts ni atributos peligrosos). */
export function renderMarkdown(md) {
  const raw = marked.parse(wikiToMarkdown(md), { gfm: true, breaks: true, async: false })
  return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } })
}
