// Barra lateral: filtros activos (búsqueda, etiqueta, concepto) + lista de notas.

import { escapeHtml } from '../core/sanitize.js'

export function relativeTime(ts) {
  const diff = Date.now() - ts
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  if (d < 30) return `hace ${d} ${d === 1 ? 'día' : 'días'}`
  return new Date(ts).toLocaleDateString('es-MX')
}

function truncate(s, n) {
  return String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s)
}

export function createSidebar(el, { onOpen, onDelete, onClearFilter }) {
  el.innerHTML = `
    <div class="sidebar-head">
      <h2>Mis notas <span class="count-pill" data-count></span></h2>
    </div>
    <div class="filter-bar hidden" data-filters></div>
    <div class="note-list" data-list></div>
  `

  const listEl = el.querySelector('[data-list]')
  const countEl = el.querySelector('[data-count]')
  const filterBar = el.querySelector('[data-filters]')

  el.addEventListener('click', (e) => {
    const clear = e.target.closest('[data-clear-filter]')
    if (clear) {
      onClearFilter?.(clear.dataset.clearFilter)
      return
    }
    const del = e.target.closest('[data-del]')
    if (del) {
      onDelete?.(del.dataset.del)
      return
    }
    const item = e.target.closest('.note-item[data-id]')
    if (item) onOpen?.(item.dataset.id)
  })

  function update({ notes, currentId, searchResults, query, tagFilter, conceptFilter, conceptTerm }) {
    countEl.textContent = notes.length || ''

    const filters = []
    if (String(query || '').trim().length >= 2) {
      filters.push({ kind: 'search', label: `“${escapeHtml(truncate(query, 22))}”` })
    }
    if (tagFilter) filters.push({ kind: 'tag', label: `#${escapeHtml(tagFilter)}` })
    if (conceptFilter) filters.push({ kind: 'concept', label: `◈ ${escapeHtml(conceptTerm || '')}` })
    filterBar.classList.toggle('hidden', !filters.length)
    filterBar.innerHTML = filters
      .map(
        (f) => `
      <span class="chip filter">
        <span class="filter-kind">${f.kind === 'search' ? 'Búsqueda' : f.kind === 'tag' ? 'Etiqueta' : 'Concepto'}</span>
        ${f.label}
        <b data-clear-filter="${f.kind}" title="Quitar filtro">✕</b>
      </span>`
      )
      .join('')

    let rows
    if (String(query || '').trim().length >= 2 && searchResults) {
      const byId = new Map(notes.map((n) => [n.id, n]))
      rows = searchResults
        .filter((r) => byId.has(r.id))
        .map((r) => ({ ...byId.get(r.id), snippet: r.snippet }))
    } else {
      rows = notes.map((n) => ({ ...n, snippet: escapeHtml(n.snippet) }))
    }
    if (tagFilter) rows = rows.filter((n) => n.tags.includes(tagFilter))
    if (conceptFilter) rows = rows.filter((n) => conceptFilter.includes(n.id))

    listEl.innerHTML =
      rows
        .map(
          (n) => `
      <div class="note-item ${n.id === currentId ? 'active' : ''}" data-id="${n.id}">
        <div class="note-item-top">
          <div class="note-item-title">${escapeHtml(n.title)}</div>
          <button class="note-del" data-del="${n.id}" aria-label="Eliminar nota" title="Eliminar nota">✕</button>
        </div>
        <div class="note-item-snippet">${n.snippet || '<span class="muted">(vacía)</span>'}</div>
        <div class="note-item-meta">
          <span>${relativeTime(n.updatedAt)}</span>
          <span class="note-item-tags">${n.tags
            .slice(0, 3)
            .map((t) => `<span class="chip mini">${escapeHtml(t)}</span>`)
            .join('')}</span>
        </div>
      </div>`
        )
        .join('') || '<p class="muted pad">Sin notas para este filtro.</p>'
  }

  return { update }
}
