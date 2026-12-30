// Ajustes (§6.12): modal con todas las opciones, persistencia INSTANTÁNEA
// (cada cambio se guarda en cuanto se toca), Esc cierra, Ctrl+, abre (app.js).

import { toast } from './toast.js'
import { downloadBackup } from './export.js'
import { BUILTIN_TEMPLATES } from '../core/exportTemplate.js'

function toggleRow(label, checked, datasetKey, hint = '') {
  return `
    <label class="toggle-row">
      <input type="checkbox" data-set="${datasetKey}" ${checked ? 'checked' : ''}>
      <span>${label}${hint ? `<em class="muted small">${hint}</em>` : ''}</span>
    </label>`
}

function rangeRow(id, label, min, max, step, value, unit = '') {
  return `
    <div class="field">
      <label for="${id}">${label}: <output data-out="${id}">${value}${unit}</output></label>
      <input type="range" id="${id}" data-set="${datasetKeyOf(id)}" min="${min}" max="${max}" step="${step}" value="${value}">
    </div>`
}

function datasetKeyOf(id) {
  return id.replace(/^set-/, '').replace(/-/g, '_')
}

export function openSettings({
  settings,
  customTemplates = [],
  speaker,
  store,
  dbSizeText = '…',
  onSet,
  onReset,
  onOpenTemplateEditor
}) {
  document.querySelector('.settings-overlay')?.remove()

  const templateOptions =
    BUILTIN_TEMPLATES.map((t) => `<option value="${t.id}">${t.name} (incluida)</option>`).join('') +
    customTemplates.map((t) => `<option value="${t.id}">${t.name}</option>`).join('')

  const overlay = document.createElement('div')
  overlay.className = 'overlay settings-overlay'
  overlay.innerHTML = `
    <div class="modal wide" role="dialog" aria-label="Ajustes">
      <header class="modal-head">
        <h2>Ajustes</h2>
        <button class="btn icon" data-close title="Cerrar (Esc)">✕</button>
      </header>
      <div class="modal-body">

        <details open>
          <summary>Apariencia</summary>
          <div class="field">
            <label for="set-theme">Tema</label>
            <select id="set-theme" data-set="theme">
              <option value="dark">Oscuro</option>
              <option value="light">Claro</option>
              <option value="auto">Automático (según el sistema)</option>
            </select>
          </div>
          <div class="field">
            <label for="set-font-family">Tipografía del editor</label>
            <select id="set-font-family" data-set="font_family">
              <option value="monospace">Monoespaciada</option>
              <option value="serif">Serif</option>
              <option value="sans">Sans</option>
            </select>
          </div>
          ${rangeRow('set-font-size', 'Tamaño de letra', 12, 24, 1, settings.font_size, 'px')}
          ${rangeRow('set-editor-width', 'Ancho del editor', 600, 1200, 20, settings.editor_width, 'px')}
        </details>

        <details>
          <summary>Etiquetas y notas relacionadas</summary>
          ${rangeRow('set-tags-max', 'Etiquetas automáticas (YAKE)', 5, 20, 1, settings.tags_max)}
          ${rangeRow('set-link-threshold', 'Umbral de similitud', 0.05, 0.5, 0.01, settings.link_threshold)}
          ${rangeRow('set-link-topk', 'Notas relacionadas (máx.)', 3, 10, 1, settings.link_topk)}
          ${toggleRow('Recalcular categorías al guardar', settings.recalc_categories_on_save, 'recalc_categories_on_save', 'La categoría es el tema (comunidad) del concepto clave de la nota.')}
        </details>

        <details>
          <summary>Búsqueda</summary>
          ${toggleRow('Coincidencia aproximada', settings.search_fuzzy, 'search_fuzzy')}
          ${toggleRow('Buscar también en etiquetas', settings.search_in_tags, 'search_in_tags')}
          ${toggleRow('Buscar en el cuerpo de las notas', settings.search_in_body, 'search_in_body')}
        </details>

        <details>
          <summary>Lectura en voz alta</summary>
          <div class="field">
            <label for="set-voice">Voz</label>
            <select id="set-voice" data-set="tts_voice">
              <option value="">Voz predeterminada del navegador</option>
            </select>
            <p class="muted small">Si no ves voces en español, tu navegador no trae voces instaladas.</p>
          </div>
          ${rangeRow('set-tts-rate', 'Velocidad', 0.5, 2, 0.1, settings.tts_rate, 'x')}
          ${toggleRow('Pausa breve entre párrafos', settings.tts_pause_paragraphs, 'tts_pause_paragraphs')}
        </details>

        <details>
          <summary>Traducción</summary>
          <div class="field-row">
            <div class="field" style="flex:1">
              <label for="set-lang-from">Desde</label>
              <select id="set-lang-from" data-set="translate_lang_from">
                <option value="es">Español</option>
                <option value="en">Inglés</option>
              </select>
            </div>
            <div class="field" style="flex:1">
              <label for="set-lang-to">Hacia</label>
              <select id="set-lang-to" data-set="translate_lang_to">
                <option value="en">Inglés</option>
                <option value="es">Español</option>
              </select>
            </div>
          </div>
          ${toggleRow('Traducir automáticamente al abrir una nota', settings.translate_auto, 'translate_auto')}
        </details>

        <details>
          <summary>Editor</summary>
          ${toggleRow('Autoguardado mientras escribo', settings.autosave, 'autosave')}
          ${toggleRow(
            'Título desde la primera línea',
            settings.title_from_first_line,
            'title_from_first_line',
            'Al autoguardar, la primera línea con texto pasa a ser el nombre de la nota; el campo de título se vuelve automático.'
          )}
          ${toggleRow('Abrir la última nota al arrancar', settings.open_last_note, 'open_last_note')}
          ${toggleRow('Procesar en segundo plano', settings.pipeline_background, 'pipeline_background', 'Etiquetas, relaciones y grafo se recalculan sin bloquear la escritura.')}
        </details>

        <details>
          <summary>Exportar</summary>
          ${toggleRow(
            'Mantener modo oscuro',
            settings.export_keep_dark,
            'export_keep_dark',
            'HTML y PDF salen con fondo carbón muy oscuro y texto gris jerarquizado (h1 el más intenso, bajando hasta h6; el párrafo conserva el mismo gris en todo el texto).'
          )}
          ${toggleRow(
            'Autoguardar también en la carpeta vinculada',
            settings.autosave_to_folder,
            'autosave_to_folder',
            'Cada guardado escribe la nota como .md en la carpeta elegida con el botón «Carpeta» (Chrome, Edge u Opera).'
          )}
          <div class="field">
            <label for="set-tpl-html">Plantilla para HTML</label>
            <select id="set-tpl-html" data-set="export_template_html">${templateOptions}</select>
          </div>
          <div class="field">
            <label for="set-tpl-pdf">Plantilla para PDF</label>
            <select id="set-tpl-pdf" data-set="export_template_pdf">${templateOptions}</select>
          </div>
          <div class="field">
            <label>Logo (PNG o SVG, máx. 200×200)</label>
            <div class="field-row">
              <label class="btn" for="set-logo-input">Subir logo…</label>
              <input type="file" id="set-logo-input" accept="image/png,image/svg+xml" hidden>
              <button class="btn" id="set-logo-remove">Quitar logo</button>
            </div>
            <p class="muted small" id="set-logo-hint"></p>
            <div id="set-logo-preview" class="logo-preview"></div>
          </div>
          <button class="btn" id="set-open-tpl-editor">Editar plantillas personalizadas…</button>
        </details>

        <details open>
          <summary>Datos</summary>
          <p class="muted small" id="set-db-size">Tamaño de los datos: ${dbSizeText} MB</p>
          <div class="field-row">
            <button class="btn" id="set-backup">Descargar respaldo</button>
            <label class="btn" for="set-import-input">Importar respaldo</label>
            <input type="file" id="set-import-input" accept="application/json,.json" hidden>
            <button class="btn danger" id="set-wipe">Borrar todo</button>
          </div>
          <button class="btn" id="set-reset" style="margin-top:12px">Restablecer valores por defecto</button>
        </details>

      </div>
      <footer class="modal-foot">
        <span class="muted small">Todo se guarda al instante. Traductor ligero local: para textos largos, revisa el resultado.</span>
        <button class="btn primary" data-close>Listo</button>
      </footer>
    </div>
  `
  document.body.appendChild(overlay)

  const $ = (sel) => overlay.querySelector(sel)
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

  // valores actuales
  $('#set-theme').value = settings.theme
  $('#set-font-family').value = settings.font_family
  $('#set-lang-from').value = settings.translate_lang_from
  $('#set-lang-to').value = settings.translate_lang_to
  $('#set-tpl-html').value = settings.export_template_html
  $('#set-tpl-pdf').value = settings.export_template_pdf

  // persistencia instantánea: cualquier cambio se aplica y guarda
  overlay.addEventListener('input', async (e) => {
    const el = e.target
    const key = el.dataset?.set
    if (!key) return
    let value
    if (el.type === 'checkbox') value = el.checked
    else if (el.type === 'range') value = Number(el.value)
    else value = key === 'tts_voice' ? el.value || null : el.value
    if (el.type === 'range') {
      const out = overlay.querySelector(`[data-out="${el.id}"]`)
      if (out) {
        const unit = key === 'tts_rate' ? 'x' : key === 'link_threshold' ? '' : 'px'
        out.textContent = `${value}${unit}`
      }
    }
    onSet(key, value)
  })

  // voces (pueden llegar tarde)
  const voiceSel = $('#set-voice')
  const loadVoices = () => {
    const voices = speaker.voices()
    const current = settings.tts_voice || ''
    voiceSel.innerHTML =
      '<option value="">Voz predeterminada del navegador</option>' +
      voices.map((v) => `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`).join('')
    if ([...voiceSel.options].some((o) => o.value === current)) voiceSel.value = current
  }
  loadVoices()
  if (typeof speechSynthesis !== 'undefined') {
    speechSynthesis.addEventListener('voiceschanged', loadVoices, { once: true })
  }

  // logo
  const logoPreview = $('#set-logo-preview')
  const logoHint = $('#set-logo-hint')
  function renderLogo(src) {
    logoPreview.innerHTML = src ? `<img src="${src}" alt="Logo actual">` : ''
    logoHint.textContent = src ? 'El logo aparece en la barra superior y en las exportaciones.' : ''
  }
  renderLogo(settings.logo)
  $('#set-logo-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!/image\/(png|svg\+xml)/.test(file.type)) {
      toast('Solo PNG o SVG', 'warn')
      return
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result)
      r.onerror = () => reject(new Error('lectura'))
      r.readAsDataURL(file)
    }).catch(() => null)
    if (!dataUrl) {
      toast('No se pudo leer el archivo', 'error')
      return
    }
    if (file.type === 'image/png') {
      const ok = await new Promise((resolve) => {
        const img = new Image()
        img.onload = () => resolve(img.naturalWidth <= 200 && img.naturalHeight <= 200)
        img.onerror = () => resolve(false)
        img.src = dataUrl
      })
      if (!ok) {
        toast('El logo debe medir 200×200 px o menos', 'warn')
        return
      }
    }
    onSet('logo', dataUrl)
    renderLogo(dataUrl)
    toast('Logo guardado', 'ok')
  })
  $('#set-logo-remove').addEventListener('click', () => {
    onSet('logo', null)
    renderLogo(null)
  })

  $('#set-open-tpl-editor').addEventListener('click', () => {
    close()
    onOpenTemplateEditor?.()
  })

  // datos
  $('#set-backup').addEventListener('click', () => downloadBackup(() => store.exportAll()))
  $('#set-import-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const count = await store.importAll(text, { mode: 'merge' })
      toast(`Se importaron ${count} notas`, 'ok')
      close()
    } catch (err) {
      toast(err.message || 'No se pudo importar el respaldo', 'error')
    }
  })
  $('#set-wipe').addEventListener('click', async () => {
    if (!confirm('¿Borrar TODAS las notas? Esta acción no se puede deshacer.')) return
    if (!confirm('¿Seguro? Descarga un respaldo antes si te interesa conservarlas.')) return
    await store.clear()
    toast('Se borraron todas las notas', 'ok')
    close()
  })
  $('#set-reset').addEventListener('click', () => {
    if (!confirm('¿Restablecer todos los ajustes a sus valores por defecto? (Las notas no se tocan)')) return
    onReset()
    close()
  })
}
