// Buscar y reemplazar en TODAS las notas (Ctrl+Shift+H, §6.1).
// La lógica pura (encontrar/reemplazar) está separada y testeada.

import { escapeHtml } from '../core/sanitize.js'
import { toast } from './toast.js'

export function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Construye un buscador (regex segura) según las opciones.
 * Devuelve {count, replace} o null si el patrón es inválido.
 */
export function buildMatcher(query, { regex = false, caseSensitive = false } = {}) {
  if (!query) return null
  const source = regex ? query : escapeRegExp(query)
  let re
  try {
    re = new RegExp(source, caseSensitive ? 'g' : 'gi')
  } catch {
    return null
  }
  return {
    count: (t) => {
      re.lastIndex = 0
      return (String(t || '').match(re) || []).length
    },
    replace: (t, rep) => {
      re.lastIndex = 0
      return String(t || '').replace(re, () => String(rep ?? ''))
    }
  }
}

/** Coincidencias por nota, ordenadas por total. */
export function findAll(notes, query, opts) {
  const m = buildMatcher(query, opts)
  if (!m) return []
  return notes
    .map((n) => {
      const inBody = m.count(n.body)
      const inTitle = m.count(n.title)
      const total = inBody + inTitle
      return total ? { id: n.id, title: n.title, inBody, inTitle, total } : null
    })
    .filter(Boolean)
    .sort((a, b) => b.total - a.total)
}

/** Cambios a aplicar (solo notas afectadas). */
export function applyReplacements(notes, query, replacement, opts) {
  const m = buildMatcher(query, opts)
  if (!m) return []
  return notes
    .map((n) => {
      const body = m.replace(n.body, replacement)
      const title = m.replace(n.title, replacement)
      return body !== n.body || title !== n.title ? { id: n.id, title, body } : null
    })
    .filter(Boolean)
}

export function openFindReplace({ getNotes, onApply }) {
  document.querySelector('.findreplace-overlay')?.remove()

  const overlay = document.createElement('div')
  overlay.className = 'overlay findreplace-overlay'
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-label="Buscar y reemplazar en todas las notas">
      <header class="modal-head">
        <h2>Buscar y reemplazar en todas las notas</h2>
        <button class="btn icon" data-close title="Cerrar">✕</button>
      </header>
      <div class="modal-body">
        <div class="fr-row">
          <input data-find type="text" placeholder="Buscar…" autocomplete="off" aria-label="Buscar">
          <input data-replace type="text" placeholder="Reemplazar con…" autocomplete="off" aria-label="Reemplazar con">
        </div>
        <label class="fr-opt"><input data-regex type="checkbox"> Expresión regular (regex)</label>
        <label class="fr-opt"><input data-case type="checkbox"> Distinguir mayúsculas</label>
        <div class="fr-results" data-results><p class="muted small">Escribe algo para buscar.</p></div>
      </div>
      <footer class="modal-foot">
        <span class="muted small" data-summary></span>
        <button class="btn primary" data-apply disabled>Reemplazar todo</button>
      </footer>
    </div>
  `
  document.body.appendChild(overlay)

  const find = overlay.querySelector('[data-find]')
  const replace = overlay.querySelector('[data-replace]')
  const regexEl = overlay.querySelector('[data-regex]')
  const caseEl = overlay.querySelector('[data-case]')
  const resultsEl = overlay.querySelector('[data-results]')
  const applyBtn = overlay.querySelector('[data-apply]')
  const summaryEl = overlay.querySelector('[data-summary]')
  let matches = []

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

  function refresh() {
    const q = find.value
    const opts = { regex: regexEl.checked, caseSensitive: caseEl.checked }
    matches = q ? findAll(getNotes(), q, opts) : []
    const badRegex = regexEl.checked && q && !buildMatcher(q, opts)
    const totalNotes = matches.length
    const totalHits = matches.reduce((a, m) => a + m.total, 0)
    summaryEl.textContent = q
      ? badRegex
        ? 'Regex inválida'
        : `${totalHits} coincidencia${totalHits === 1 ? '' : 's'} en ${totalNotes} nota${totalNotes === 1 ? '' : 's'}`
      : ''
    applyBtn.disabled = !totalHits || badRegex
    resultsEl.innerHTML = badRegex
      ? '<p class="muted small">La expresión regular no es válida.</p>'
      : totalNotes
      ? matches
          .slice(0, 30)
          .map(
            (m) => `
        <div class="fr-row-item">
          <span class="fr-title">${escapeHtml(m.title)}</span>
          <span class="fr-count">${m.total} ${m.total === 1 ? 'vez' : 'veces'}${m.inTitle ? ` · ${m.inTitle} en el título` : ''}</span>
        </div>`
          )
          .join('') + (totalNotes > 30 ? `<p class="muted small">…y ${totalNotes - 30} notas más.</p>` : '')
      : '<p class="muted small">Sin coincidencias.</p>'
  }

  for (const el of [find, regexEl, caseEl]) el.addEventListener('input', refresh)

  applyBtn.addEventListener('click', async () => {
    const q = find.value
    if (!q) return
    const opts = { regex: regexEl.checked, caseSensitive: caseEl.checked }
    const changes = applyReplacements(getNotes(), q, replace.value, opts)
    if (!changes.length) return
    const ok = confirm(`¿Reemplazar en ${changes.length} nota${changes.length === 1 ? '' : 's'}?`)
    if (!ok) return
    await onApply(changes)
    toast(`Reemplazo aplicado en ${changes.length} nota${changes.length === 1 ? '' : 's'}`, 'ok')
    refresh()
  })

  find.focus()
  refresh()
}
