// Resultados de búsqueda en un panel bajo la barra superior (§6.5):
// flechas para navegar, Enter abre el primero, Esc cierra, máximo configurable.

import { escapeHtml } from '../core/sanitize.js'
import { highlightTerms } from '../core/search.js'
import { normalizeText } from '../core/tfidf.js'
import { relativeTime } from './sidebar.js'

export function createSearchOverlay({ input, limit = 50, onOpen }) {
  const drop = document.createElement('div')
  drop.className = 'search-drop hidden'
  drop.setAttribute('role', 'listbox')
  input.parentNode.appendChild(drop)
  let items = []
  let active = -1

  function render() {
    if (!items.length) {
      drop.classList.add('hidden')
      drop.innerHTML = ''
      return
    }
    drop.classList.remove('hidden')
    drop.innerHTML = items
      .map(
        (r, i) => `
      <button class="drop-item ${i === active ? 'active' : ''}" data-i="${i}" role="option" aria-selected="${i === active}">
        <span class="drop-title">${highlightTerms(r.title || '', r.terms || [])}</span>
        <span class="drop-snippet">${r.snippet || ''}</span>
        <span class="drop-date">${escapeHtml(relativeTime(r.updatedAt || Date.now()))}</span>
      </button>`
      )
      .join('')
  }

  function hide() {
    items = []
    active = -1
    drop.classList.add('hidden')
    drop.innerHTML = ''
  }

  function pick(i) {
    const it = items[i]
    if (it) {
      onOpen?.(it.id)
      hide()
    }
  }

  drop.addEventListener('mousedown', (e) => {
    const item = e.target.closest('.drop-item')
    if (item) {
      e.preventDefault()
      pick(Number(item.dataset.i))
    }
  })

  input.addEventListener('keydown', (e) => {
    if (drop.classList.contains('hidden')) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      active = Math.min(active + 1, items.length - 1)
      render()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      active = Math.max(active - 1, 0)
      render()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(Math.max(0, active))
    } else if (e.key === 'Escape') {
      hide()
    }
  })

  input.addEventListener('blur', () => setTimeout(hide, 160))

  /** results: [{id, title, snippet, updatedAt}] — query para resaltar el título. */
  function update(results, query = '') {
    const terms = [...new Set(normalizeText(query).split(/\s+/).filter(Boolean))]
    items = results.slice(0, limit).map((r) => ({ ...r, terms }))
    active = items.length ? 0 : -1
    render()
  }

  return { update, hide }
}
