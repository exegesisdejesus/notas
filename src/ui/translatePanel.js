// Panel lateral temporal de traducción (§6.8): muestra la traducción pero
// NO la guarda; el usuario decide si crear una copia como nota nueva.

import { translate } from '../core/translator.js'
import { escapeHtml } from '../core/sanitize.js'
import { canTranslate } from '../core/translator.js'

export function openTranslatePanel({ note, dir = 'es-en', onCreateCopy }) {
  document.querySelector('.translate-panel')?.remove()

  const toEn = dir === 'es-en'
  const translated = translate(note.body || '', dir)
  const useful = canTranslate(note.body || '', dir)
  const title = toEn ? `${note.title} (EN)` : note.title.replace(/\s*\(EN\)$/, '')

  const panel = document.createElement('aside')
  panel.className = 'translate-panel'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', 'Traducción')
  panel.innerHTML = `
    <header class="tp-head">
      <strong>Traducción ${toEn ? 'ES → EN' : 'EN → ES'}</strong>
      <button class="btn icon" data-close title="Cerrar">✕</button>
    </header>
    <p class="tp-note">Panel temporal: no se guarda en la nota.</p>
    <div class="tp-body">
      ${translated ? escapeHtml(translated) : '<em class="muted">Nota vacía: no hay nada que traducir.</em>'}
      ${translated && !useful ? '<p class="muted small">Casi ninguna palabra del texto está en el diccionario ligero; el resultado es casi idéntico al original.</p>' : ''}
    </div>
    <footer class="tp-foot">
      <button class="btn" data-copy title="Guardar como nota nueva">Crear copia traducida</button>
    </footer>
  `
  document.body.appendChild(panel)

  panel.querySelector('[data-close]').addEventListener('click', () => panel.remove())
  panel.querySelector('[data-copy]').addEventListener('click', () => {
    onCreateCopy?.({ title, body: translated })
    panel.remove()
  })

  return {
    close: () => panel.remove()
  }
}
