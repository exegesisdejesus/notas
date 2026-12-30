// Panel derecho: categoría automática, etiquetas (con sugerencias YAKE y
// alta manual), y notas relacionadas con barra de similitud + términos comunes.

import { escapeHtml } from '../core/sanitize.js'

function esc(s) {
  return escapeHtml(String(s))
}

export function createRail(el, { onOpen, onFilterTag, onAddTag, onRemoveTag }) {
  el.innerHTML = `
    <section class="rail-block">
      <h3>Categoría</h3>
      <div data-category><span class="muted small">—</span></div>
    </section>
    <section class="rail-block">
      <h3>Etiquetas</h3>
      <div class="chips" data-tags></div>
      <div class="tag-add">
        <input data-tag-input type="text" placeholder="Añadir etiqueta y Enter…" maxlength="40" aria-label="Añadir etiqueta">
      </div>
      <h4>Sugeridas automáticamente</h4>
      <div class="chips" data-suggested><span class="muted small">…</span></div>
    </section>
    <section class="rail-block">
      <h3>Notas relacionadas</h3>
      <div data-related></div>
    </section>
  `

  const categoryEl = el.querySelector('[data-category]')
  const tagsEl = el.querySelector('[data-tags]')
  const suggestedEl = el.querySelector('[data-suggested]')
  const relatedEl = el.querySelector('[data-related]')
  const tagInput = el.querySelector('[data-tag-input]')

  el.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rmtag]')
    if (rm) {
      onRemoveTag?.(rm.dataset.rmtag)
      return
    }
    const add = e.target.closest('[data-addtag]')
    if (add) {
      onAddTag?.(add.dataset.addtag)
      return
    }
    const chip = e.target.closest('.chip.tag[data-tag]')
    if (chip) {
      onFilterTag?.(chip.dataset.tag)
      return
    }
    const open = e.target.closest('[data-open]')
    if (open) onOpen?.(open.dataset.open)
  })

  tagInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const value = tagInput.value.trim().toLowerCase()
      if (value) {
        onAddTag?.(value)
        tagInput.value = ''
      }
    }
  })

  function update({ note, suggested = [], related = [], category = null }) {
    if (!note) {
      categoryEl.innerHTML = '<span class="muted small">—</span>'
      tagsEl.innerHTML = '<span class="muted small">Sin nota abierta.</span>'
      suggestedEl.innerHTML = ''
      relatedEl.innerHTML = '<p class="muted small">Abre una nota para ver sus conexiones.</p>'
      return
    }

    categoryEl.innerHTML = category?.category
      ? `<span class="chip category"${category.color ? ` style="border-color:${category.color};color:${category.color}"` : ''}>◈ ${esc(category.category)}</span>`
      : '<span class="muted small">Sin clasificar todavía.</span>'

    tagsEl.innerHTML =
      note.tags
        .map(
          (t) => `<span class="chip tag" data-tag="${esc(t)}" title="Filtrar por esta etiqueta">${esc(t)} <b data-rmtag="${esc(t)}" title="Quitar etiqueta">✕</b></span>`
        )
        .join('') || '<span class="muted small">Se añaden solas al guardar (YAKE).</span>'

    suggestedEl.innerHTML = suggested.length
      ? suggested
          .map((t) => `<span class="chip suggest" data-addtag="${esc(t)}" title="Añadir esta etiqueta">+ ${esc(t)}</span>`)
          .join('')
      : '<span class="muted small">Sin sugerencias por ahora.</span>'

    relatedEl.innerHTML = related.length
      ? related
          .map(
            (r) => `
      <button class="related-item" data-open="${r.id}" title="Abrir: ${esc(r.title)}">
        <span class="related-kind ${r.kind}">${r.kind === 'wiki' ? 'enlace' : 'simil'}</span>
        <span class="related-main">
          <span class="related-title">${esc(r.title)}</span>
          <span class="score-track${r.kind === 'wiki' ? ' wiki' : ''}" title="Similitud: ${Math.round(r.sim * 100)}%">
            <span class="score-fill" style="width:${Math.min(100, Math.round(r.sim * 100))}%"></span>
          </span>
          ${
            r.sharedTerms?.length
              ? `<span class="shared-terms">${r.sharedTerms
                  .slice(0, 4)
                  .map((t) => `<i>${esc(t)}</i>`)
                  .join('')}</span>`
              : ''
          }
        </span>
        ${r.kind === 'sim' ? `<span class="related-sim">${Math.round(r.sim * 100)}%</span>` : ''}
      </button>`
          )
          .join('')
      : '<p class="muted small">Aún sin notas relacionadas. Escribe más contenido parecido en otras notas o usa enlaces [[así]].</p>'
  }

  return { update }
}
