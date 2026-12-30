// Exportación (§6.9–§6.11): nota → HTML con plantilla de variables,
// PDF vía iframe oculto + diálogo de impresión, Markdown y respaldo JSON.

import { renderTemplate, buildVars, BUILTIN_TEMPLATES } from '../core/exportTemplate.js'
import { normalizeText } from '../core/tfidf.js'
import { toast } from './toast.js'

export function slugify(s) {
  return (
    normalizeText(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'nota'
  )
}

export function downloadBlob(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/** HTML final de una nota usando una plantilla (builtin o personalizada). */
export function renderNoteDoc(
  note,
  { templateHtml = BUILTIN_TEMPLATES[0].html, related = [], logo = null } = {}
) {
  return renderTemplate(templateHtml, buildVars(note, { related, logo }))
}

/** Descarga la nota como archivo HTML independiente (Blob + objectURL). */
export function downloadHtml(note, opts = {}) {
  const doc = renderNoteDoc(note, opts)
  downloadBlob(new Blob([doc], { type: 'text/html;charset=utf-8' }), `${slugify(note.title)}.html`)
  toast('Nota exportada como HTML', 'ok')
}

/** Descarga el markdown original de la nota. */
export function downloadMarkdown(note) {
  const md = `# ${note.title}\n\n${note.body}\n`
  downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${slugify(note.title)}.md`)
  toast('Nota exportada como Markdown', 'ok')
}

/**
 * PDF (§6.10): inyecta la nota en un <iframe> oculto (con la hoja de estilos
 * de impresión incluida en la plantilla) y llama window.print() ahí.
 */
export function printPdf(note, opts = {}) {
  const doc = renderNoteDoc(note, opts)
  // Chrome/Edge proponen como nombre del archivo PDF el document.title de la
  // página impresa: ponemos el título de la nota mientras dura la impresión
  // (antes proponía siempre "notas.pdf") y lo restauramos al cerrar el diálogo.
  const prevTitle = document.title
  const restoreTitle = () => {
    try {
      document.title = prevTitle
    } catch {
      /* noop */
    }
  }
  document.title = String(note.title || 'nota').trim().slice(0, 120) || 'nota'
  const iframe = document.createElement('iframe')
  iframe.title = 'Vista de impresión'
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText =
    'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;'
  iframe.onload = () => {
    try {
      const win = iframe.contentWindow
      win?.addEventListener?.('afterprint', restoreTitle)
      win?.focus()
      win?.print()
      setTimeout(() => {
        restoreTitle()
        iframe.remove()
      }, 60000)
    } catch {
      restoreTitle()
      iframe.remove()
      const win = window.open('', '_blank')
      if (win) {
        win.document.write(doc)
        win.document.close()
        win.focus()
      } else {
        toast('El navegador bloqueó la ventana de impresión.', 'warn', 4200)
      }
    }
  }
  document.body.appendChild(iframe)
  iframe.srcdoc = doc
}

/** Respaldo completo (JSON) de todas las notas. */
export function downloadBackup(exportAllFn) {
  const json = exportAllFn()
  downloadBlob(
    new Blob([json], { type: 'application/json' }),
    `respaldo-notas-${new Date().toISOString().slice(0, 10)}.json`
  )
  toast('Respaldo descargado', 'ok')
}
