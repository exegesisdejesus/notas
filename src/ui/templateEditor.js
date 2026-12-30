// Editor de plantillas de exportación personalizadas (§6.11):
// crear, editar, eliminar y previsualizar con la nota actual.

import { escapeHtml } from '../core/sanitize.js'
import { renderNoteDoc } from './export.js'
import { toast } from './toast.js'

export function openTemplateEditor({ templates, currentNote, onChange }) {
  document.querySelector('.tpl-editor-overlay')?.remove()

  const overlay = document.createElement('div')
  overlay.className = 'overlay tpl-editor-overlay'
  overlay.innerHTML = `
    <div class="modal wide" role="dialog" aria-label="Plantillas de exportación">
      <header class="modal-head">
        <h2>Plantillas de exportación</h2>
        <button class="btn icon" data-close title="Cerrar">✕</button>
      </header>
      <div class="modal-body">
        <div class="field-row" style="margin-bottom:10px">
          <select data-list aria-label="Plantilla"></select>
          <button class="btn" data-new>Nueva</button>
        </div>
        <div class="field">
          <label for="tpl-name">Nombre</label>
          <input data-name type="text" maxlength="60" placeholder="Mi plantilla">
        </div>
        <div class="field">
          <label for="tpl-html">HTML de la plantilla (variables: {{title}}, {{body}}, {{tags}}, {{date}}, {{links}}, {{logo}}, {{stats.word_count}}, {{stats.reading_time}}, {{body_raw}}, {{#if links}}…{{/if}})</label>
          <textarea data-html rows="12" spellcheck="false"></textarea>
        </div>
      </div>
      <footer class="modal-foot">
        <button class="btn danger" data-delete>Eliminar</button>
        <span class="flex-spacer"></span>
        <button class="btn" data-preview>Previsualizar</button>
        <button class="btn primary" data-save>Guardar</button>
      </footer>
    </div>
  `
  document.body.appendChild(overlay)

  const list = overlay.querySelector('[data-list]')
  const nameEl = overlay.querySelector('[data-name]')
  const htmlEl = overlay.querySelector('[data-html]')
  let items = templates.map((t) => ({ ...t }))
  let current = null

  const close = () => {
    document.removeEventListener('keydown', onKey)
    overlay.remove()
  }
  const onKey = (e) => {
    if (e.key === 'Escape') close()
  }
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.closest('[data-close]')) close()
  })
  document.addEventListener('keydown', onKey)

  function renderList() {
    list.innerHTML =
      items.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('') ||
      '<option value="">(sin plantillas personalizadas)</option>'
  }

  function load(id) {
    current = items.find((t) => t.id === id) || null
    nameEl.value = current?.name || ''
    htmlEl.value = current?.html || ''
  }

  list.addEventListener('change', () => load(list.value))

  overlay.querySelector('[data-new]').addEventListener('click', () => {
    current = null
    list.value = ''
    nameEl.value = ''
    htmlEl.value = `<!DOCTYPE html>\n<html lang="es">\n<head><meta charset="UTF-8"><title>{{title}}</title>\n<style>body{font-family:system-ui;max-width:760px;margin:2rem auto;padding:0 1rem}\nh1{color:#0969da}</style></head>\n<body>\n<h1>{{title}}</h1>\n<p class="meta">{{date}} · {{stats.word_count}} palabras</p>\n<div class="tags">{{tags}}</div>\n<div class="content">{{body}}</div>\n</body>\n</html>\n`
    nameEl.focus()
  })

  overlay.querySelector('[data-save]').addEventListener('click', async () => {
    const name = nameEl.value.trim() || 'Plantilla sin nombre'
    const html = htmlEl.value
    if (!html.trim()) {
      toast('La plantilla necesita algo de HTML', 'warn')
      return
    }
    const saved = { id: current?.id, name, html }
    const finalTpl = await onChange.save(saved)
    items = (await onChange.list()).map((t) => ({ ...t }))
    current = items.find((t) => t.id === finalTpl.id) || null
    renderList()
    if (current) list.value = current.id
    toast('Plantilla guardada', 'ok')
  })

  overlay.querySelector('[data-delete]').addEventListener('click', async () => {
    if (!current) return
    if (!confirm(`¿Eliminar la plantilla "${current.name}"?`)) return
    await onChange.remove(current.id)
    items = (await onChange.list()).map((t) => ({ ...t }))
    renderList()
    load(items[0]?.id || null)
    toast('Plantilla eliminada', 'ok')
  })

  overlay.querySelector('[data-preview]').addEventListener('click', () => {
    if (!currentNote) {
      toast('Abre una nota para previsualizar la plantilla', 'warn')
      return
    }
    const doc = renderNoteDoc(currentNote, { templateHtml: htmlEl.value })
    const frame = document.createElement('iframe')
    frame.className = 'tpl-preview-frame'
    overlay.querySelector('.modal').appendChild(frame)
    frame.srcdoc = doc
    setTimeout(() => frame.remove(), 60000)
  })

  renderList()
  load(items[0]?.id || null)
}
