// Controlador principal: arranque (IndexedDB), layout, routing hash
// (#/editor, #/graph, #/stats, #/settings), autoguardado (2 s, §6.1) con
// pipeline (etiquetas YAKE, notas [[wiki]] nuevas, categorías), búsqueda,
// TTS, traducción, exportación con plantillas y atajos de teclado.

import { NoteStore, ensureSeeded, wordCount, titleFromBody } from '../core/store.js'
import { SettingsRepo, TemplatesRepo, estimateDbSize } from '../core/db.js'
import { SEED_NOTES } from '../data/seed.js'
import { NoteSearch } from '../core/search.js'
import { buildModel, relatedNotes, normalizeText } from '../core/tfidf.js'
import { suggestTags } from '../core/yake.js'
import { extractWikiLinks, renderMarkdown } from '../core/sanitize.js'
import { mergedTags, missingWikiTargets } from '../core/pipeline.js'
import { noteCategories } from '../core/graph.js'
import { templateById, effectiveTemplateId } from '../core/exportTemplate.js'
import { createEditor } from './editor.js'
import { createGraphView } from './graphView.js'
import { renderStats } from './statsView.js'
import { openSettings } from './settingsView.js'
import { openTemplateEditor } from './templateEditor.js'
import { openNewNoteDialog } from './templates.js'
import { createSidebar } from './sidebar.js'
import { createRail } from './rail.js'
import { createSearchOverlay } from './searchOverlay.js'
import { openFindReplace } from './findReplace.js'
import { openTranslatePanel } from './translatePanel.js'
import { Speaker } from './tts.js'
import { downloadHtml, printPdf, downloadMarkdown } from './export.js'
import {
  fsSupported, pickFolder, pickFolderFallback, importFolder, importFiles,
  writeNoteToFolder, loadFolderHandle, ensurePermission, hasPermission
} from './folderIO.js'
import { toast } from './toast.js'

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  font_family: 'monospace',
  font_size: 16,
  editor_width: 720,
  logo: null,
  export_template_html: 'dark',
  export_template_pdf: 'dark',
  export_keep_dark: false,
  tags_max: 10,
  link_threshold: 0.15,
  link_topk: 5,
  recalc_categories_on_save: true,
  translate_lang_from: 'es',
  translate_lang_to: 'en',
  translate_auto: false,
  tts_voice: null,
  tts_rate: 1,
  tts_pause_paragraphs: true,
  search_fuzzy: true,
  search_in_tags: true,
  search_in_body: true,
  autosave: true,
  title_from_first_line: true,
  autosave_to_folder: false,
  pipeline_background: true,
  open_last_note: true
}

const VIEW_BY_HASH = { '#/editor': 'notes', '#/graph': 'graph', '#/stats': 'stats' }

export async function boot(root) {
  const settingsRepo = await SettingsRepo.load()
  const templatesRepo = await TemplatesRepo.load()
  const store = await NoteStore.open()
  const search = new NoteSearch()
  const speaker = new Speaker()
  let settings = { ...DEFAULT_SETTINGS, ...settingsRepo.all() }

  const state = {
    view: 'notes', currentId: null, preview: false,
    query: '', searchResults: null,
    tagFilter: null, conceptFilter: null, conceptTerm: null
  }
  let model = buildModel([])
  let saveTimer = null
  let railTimer = null
  let statsTimer = null
  let categoryTimer = null
  let indexTimer = null
  let suppressEditorEvents = false

  root.innerHTML = `
    <header class="topbar">
      <div class="brand" title="Notas">
        <svg class="brand-icon" viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="6" width="52" height="52" rx="12" fill="currentColor" opacity="0.92"/><line x1="18" y1="20" x2="46" y2="20" stroke="#fff7ed" stroke-width="4" stroke-linecap="round"/><line x1="18" y1="32" x2="42" y2="32" stroke="#fff7ed" stroke-width="4" stroke-linecap="round"/><line x1="18" y1="44" x2="36" y2="44" stroke="#fde6c8" stroke-width="4" stroke-linecap="round"/></svg>
        <img class="brand-logo hidden" data-logo alt="">
        <span class="brand-name">Notas</span>
      </div>
      <div class="searchwrap">
        <input id="q" type="search" placeholder="Buscar en tus notas… (Ctrl+K)" autocomplete="off" aria-label="Buscar en tus notas">
      </div>
      <nav class="views" aria-label="Vistas">
        <button data-view="notes" class="view-btn active">Editor</button>
        <button data-view="graph" class="view-btn">Grafo</button>
        <button data-view="stats" class="view-btn">Estadísticas</button>
      </nav>
      <div class="actions">
        <button id="btn-folder" class="btn" aria-label="Abrir carpeta del disco" title="Importar una carpeta de notas (.md/.txt) desde el disco">📂 Carpeta</button>
        <button id="btn-new" class="btn primary" aria-label="Nueva nota">+ Nueva</button>
        <button id="btn-theme" class="btn icon" aria-label="Cambiar tema" title="Cambiar tema (claro/oscuro/automático)">◐</button>
        <button id="btn-settings" class="btn icon" aria-label="Ajustes" title="Ajustes (Ctrl+,)">⚙</button>
      </div>
    </header>
    <div class="layout">
      <aside class="sidebar" id="sidebar"></aside>
      <main class="main">
        <div id="view-notes" class="view">
          <div class="notewrap">
            <div class="notebar">
              <input id="note-title" class="title-input" placeholder="Título de la nota" maxlength="300" aria-label="Título de la nota">
              <div class="notebar-actions">
                <button id="btn-preview" class="btn" title="Alternar vista previa">👁 Vista</button>
                <button id="btn-tts" class="btn" title="Leer en voz alta">▶ Escuchar</button>
                <button id="btn-translate" class="btn" title="Traducir la nota (panel temporal)">🌐 Traducir</button>
                <div class="export-wrap">
                  <button id="btn-export" class="btn" aria-haspopup="true" title="Exportar la nota">Exportar ▾</button>
                  <div class="export-menu hidden" id="export-menu">
                    <button data-export="html">HTML (plantilla)</button>
                    <button data-export="pdf">PDF (imprimir)</button>
                    <button data-export="md">Markdown (.md)</button>
                    <button data-export="folder">Guardar en carpeta (.md)</button>
                    <div class="export-menu-sep" role="separator"></div>
                    <label class="export-keep-dark" for="export-keep-dark">
                      <input type="checkbox" id="export-keep-dark">
                      <span>Mantener modo oscuro</span>
                    </label>
                    <p class="export-keep-hint">Fondo carbón y grises jerarquizados en HTML y PDF</p>
                  </div>
                </div>
              </div>
            </div>
            <div class="savebar">
              <span id="save-state" class="save-state"></span>
              <div class="reading-strip" id="reading-strip" hidden></div>
              <span id="stats-bar" class="stats-bar"></span>
            </div>
            <div class="editor-area">
              <div id="editor-host" class="editor-host"></div>
              <div id="preview" class="preview markdown-body hidden"></div>
              <div id="empty-state" class="empty-state">
                <p class="empty-big">No hay ninguna nota abierta</p>
                <p>Elige una de la lista o crea una nueva con <strong>+ Nueva</strong>.</p>
              </div>
            </div>
            <aside class="rail" id="rail"></aside>
          </div>
        </div>
        <div id="view-graph" class="view hidden"></div>
        <div id="view-stats" class="view hidden"></div>
      </main>
    </div>
  `

  const $ = (sel) => root.querySelector(sel)
  const qInput = $('#q')
  const titleInput = $('#note-title')
  const editorHost = $('#editor-host')
  const previewEl = $('#preview')
  const emptyEl = $('#empty-state')
  const saveStateEl = $('#save-state')
  const statsEl = $('#stats-bar')
  const readingStrip = $('#reading-strip')
  const viewNotes = $('#view-notes')
  const viewGraph = $('#view-graph')
  const viewStats = $('#view-stats')
  const exportMenu = $('#export-menu')

  const editor = createEditor(editorHost, {
    theme: resolvedTheme(),
    fontSize: settings.font_size,
    fontFamily: settings.font_family,
    onChange: (text) => {
      if (suppressEditorEvents) return
      queueSave()
      updateStats(text)
      clearTimeout(railTimer)
      railTimer = setTimeout(renderRail, 900)
    },
    titles: () => store.list().filter((n) => n.id !== state.currentId).map((n) => n.title)
  })

  const sidebar = createSidebar($('#sidebar'), {
    onOpen: (id) => openNote(id),
    onDelete: async (id) => {
      const note = store.get(id)
      if (note && confirm(`¿Eliminar "${note.title}"?`)) {
        await store.remove(id)
        toast('Nota eliminada', 'ok')
      }
    },
    onClearFilter: clearFilter
  })

  const rail = createRail($('.rail'), {
    onOpen: (id) => openNote(id),
    onFilterTag: (tag) => {
      state.tagFilter = state.tagFilter === tag ? null : tag
      sidebarUpdate()
    },
    onAddTag: addManualTag,
    onRemoveTag: removeTag
  })

  const searchOverlay = createSearchOverlay({
    input: qInput,
    limit: 50,
    onOpen: (id) => openNote(id)
  })

  const graphView = createGraphView(viewGraph, {
    getNotes: allNotes,
    minSim: settings.link_threshold,
    onOpenNote: (id) => {
      switchView('notes')
      openNote(id)
    },
    onMinSimChange: (v) => setSetting('link_threshold', v),
    onFilterByConcept: (noteIds, term) => {
      state.conceptFilter = noteIds.length ? noteIds : null
      state.conceptTerm = term
      state.tagFilter = null
      switchView('notes')
      sidebarUpdate()
      toast(noteIds.length ? `Filtradas ${noteIds.length} notas con “${term}”` : `Ninguna nota usa “${term}”`, 'info', 2400)
    }
  })

  /* ---------- apariencia ---------- */

  function resolvedTheme() {
    if (settings.theme !== 'auto') return settings.theme
    return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  }

  function applyAppearance() {
    document.documentElement.dataset.theme = resolvedTheme()
    document.documentElement.style.setProperty('--editor-w', `${settings.editor_width}px`)
    document.documentElement.dataset.font = settings.font_family
    editor.setTheme(resolvedTheme())
    editor.setFontSize(settings.font_size)
    editor.setFontFamily(settings.font_family)
    const logoEl = $('[data-logo]')
    if (settings.logo) {
      logoEl.src = settings.logo
      logoEl.classList.remove('hidden')
    } else {
      logoEl.classList.add('hidden')
    }
    speaker.setRate(settings.tts_rate)
    speaker.pauseParagraphs = settings.tts_pause_paragraphs
    speaker.setVoice(settings.tts_voice)
    // Título automático: mientras esté activo, el campo de título lo genera el autoguardado
    titleInput.readOnly = !!settings.title_from_first_line
    titleInput.title = settings.title_from_first_line
      ? 'Título automático desde la primera línea de la nota (se puede cambiar en Ajustes → Editor)'
      : ''
    const keepDarkBox = $('#export-keep-dark')
    if (keepDarkBox) keepDarkBox.checked = !!settings.export_keep_dark
  }

  function setSetting(key, value) {
    settings = { ...settings, [key]: value }
    settingsRepo.set(key, value)
    applyAppearance()
    if (['search_in_tags', 'search_in_body'].includes(key)) rebuildIndex()
    if (['link_threshold', 'link_topk'].includes(key)) renderRail()
  }

  $('#btn-theme').addEventListener('click', () => {
    const order = ['auto', 'light', 'dark']
    setSetting('theme', order[(order.indexOf(settings.theme) + 1) % order.length])
    toast(
      settings.theme === 'auto' ? 'Tema: automático' : settings.theme === 'light' ? 'Tema: claro' : 'Tema: oscuro',
      'info',
      1400
    )
  })

  /* ---------- derivados del almacén ---------- */

  function allNotes() {
    return store.list().map((n) => store.get(n.id)).filter(Boolean)
  }

  function refreshModel() {
    model = buildModel(allNotes())
  }

  function rebuildIndex() {
    clearTimeout(indexTimer)
    indexTimer = setTimeout(() => {
      search.rebuild(allNotes(), {
        inTags: settings.search_in_tags,
        inBody: settings.search_in_body
      })
    }, 60)
  }

  function sidebarUpdate() {
    sidebar.update({
      notes: store.list(),
      currentId: state.currentId,
      searchResults: state.searchResults,
      query: state.query,
      tagFilter: state.tagFilter,
      conceptFilter: state.conceptFilter,
      conceptTerm: state.conceptTerm
    })
  }

  store.onChange(() => {
    sidebarUpdate()
    rebuildIndex()
    refreshModel()
    if (state.currentId && !store.get(state.currentId)) {
      const first = store.list()[0]
      if (first) openNote(first.id)
      else setNoNoteOpen()
    } else if (state.currentId) {
      renderRail()
    }
    if (state.view === 'graph') graphView.refresh()
    if (state.view === 'stats') renderStats(viewStats, allNotes())
  })

  /* ---------- nota abierta ---------- */

  function setNoNoteOpen() {
    state.currentId = null
    titleInput.value = ''
    editor.setText('', { resetHistory: true })
    editorHost.classList.add('hidden')
    previewEl.classList.add('hidden')
    emptyEl.classList.remove('hidden')
    saveStateEl.textContent = ''
    statsEl.textContent = ''
    rail.update({ note: null })
    stopReading()
  }

  function openNote(id) {
    const note = store.get(id)
    if (!note) return
    stopReading()
    state.currentId = id
    suppressEditorEvents = true
    titleInput.value = note.title
    editor.setText(note.body, { resetHistory: true })
    suppressEditorEvents = false
    emptyEl.classList.add('hidden')
    editorHost.classList.remove('hidden')
    if (state.preview) renderPreview(note)
    updateStats(note.body)
    renderRail()
    sidebarUpdate()
    settingsRepo.set('last_note_id', id)
    if (settings.translate_auto) openTranslateDialog()
  }

  /* ---------- autoguardado + pipeline (§5) ---------- */

  function queueSave() {
    if (!state.currentId) return
    if (!settings.autosave) {
      saveStateEl.textContent = 'Autoguardado desactivado (Ctrl+S para guardar)'
      saveStateEl.dataset.state = 'saving'
      return
    }
    saveStateEl.textContent = 'Guardando…'
    saveStateEl.dataset.state = 'saving'
    clearTimeout(saveTimer)
    saveTimer = setTimeout(flushSave, 2000)
  }

  async function flushSave() {
    if (!state.currentId) return
    clearTimeout(saveTimer)
    const note = store.get(state.currentId)
    if (!note) return
    const body = editor.getText()
    // Título automático (§6.1): la primera línea con texto pasa a ser el nombre
    // de la nota en cada autoguardado (Ajustes → Editor para desactivarlo).
    let title = titleInput.value
    if (settings.title_from_first_line) {
      const auto = titleFromBody(body)
      if (auto) {
        title = auto
        if (titleInput.value !== auto) titleInput.value = auto
      }
    }
    const tags = mergedTags({ ...note, title, body }, { tagsMax: settings.tags_max })
    await store.update(note.id, { title, body, tags })
    const missing = missingWikiTargets({ ...note, title, body }, allNotes().filter((n) => n.id !== note.id))
    if (missing.length) {
      for (const t of missing) await store.create({ title: t, body: '' })
      toast(
        missing.length === 1 ? 'Se creó 1 nota desde un enlace [[…]]' : `Se crearon ${missing.length} notas desde enlaces [[…]]`,
        'ok',
        3200
      )
    }
    if (settings.recalc_categories_on_save) {
      clearTimeout(categoryTimer)
      categoryTimer = setTimeout(() => {
        const notes = allNotes()
        if (!notes.length || !state.currentId) return
        const { categories } = noteCategories(notes, { perNote: 6 })
        const cat = categories.get(state.currentId)
        const current = store.get(state.currentId)
        if (cat?.category && current && cat.category !== current.category) {
          store.update(state.currentId, { category: cat.category })
        }
      }, 1200)
    }
    if (settings.autosave_to_folder) saveNoteToLinkedFolder({ title, body })
    saveStateEl.textContent = `Guardado ✓ ${new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
    saveStateEl.dataset.state = 'saved'
  }

  function updateStats(text) {
    clearTimeout(statsTimer)
    statsTimer = setTimeout(() => {
      const body = String(text || '')
      const words = wordCount(body)
      const unique = new Set((body.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])).size
      const sentences = (body.match(/[.!?;\n]+/g) || []).length || (words ? 1 : 0)
      const avg = sentences ? Math.round((words / sentences) * 10) / 10 : 0
      const minutes = Math.max(words ? 1 : 0, Math.round(words / 200))
      statsEl.textContent = words
        ? `${words} palabras · ${body.length} caracteres · ${minutes} min lectura · ${unique} únicas · ${avg} por frase`
        : ''
    }, 300)
  }

  /* ---------- panel derecho ---------- */

  function renderRail() {
    const note = state.currentId ? store.get(state.currentId) : null
    if (!note) {
      rail.update({ note: null })
      return
    }
    const suggested = suggestTags(note.body, { top: 4 }).filter((t) => !note.tags.includes(t))
    const byTitle = new Map(allNotes().map((n) => [normalizeText(n.title), n]))
    const rows = []
    for (const title of extractWikiLinks(note.body)) {
      const target = byTitle.get(normalizeText(title))
      if (target && target.id !== note.id && !rows.some((r) => r.id === target.id)) {
        rows.push({ id: target.id, title: target.title, kind: 'wiki', sim: 1, sharedTerms: [] })
      }
    }
    for (const r of relatedNotes(model, note.id, { min: settings.link_threshold, max: settings.link_topk })) {
      if (!rows.some((x) => x.id === r.id)) rows.push({ ...r, kind: 'sim' })
    }
    rail.update({
      note,
      suggested,
      related: rows.slice(0, settings.link_topk),
      category: { category: note.category, color: null }
    })
  }

  async function addManualTag(tag) {
    const note = store.get(state.currentId)
    if (!note || note.tags.includes(tag)) return
    await store.update(note.id, {
      tags: [...note.tags, tag],
      manualTags: [...new Set([...note.manualTags, tag])],
      blockedTags: note.blockedTags.filter((t) => t !== tag)
    })
  }

  async function removeTag(tag) {
    const note = store.get(state.currentId)
    if (!note) return
    await store.update(note.id, {
      tags: note.tags.filter((t) => t !== tag),
      manualTags: note.manualTags.filter((t) => t !== tag),
      blockedTags: [...new Set([...note.blockedTags, tag])]
    })
  }

  /* ---------- filtros y búsqueda (§6.5) ---------- */

  function clearFilter(kind) {
    if (kind === 'search') {
      qInput.value = ''
      state.query = ''
      state.searchResults = null
      searchOverlay.hide()
    } else if (kind === 'tag') {
      state.tagFilter = null
    } else if (kind === 'concept') {
      state.conceptFilter = null
      state.conceptTerm = null
    }
    sidebarUpdate()
  }

  let searchTimer = null
  qInput.addEventListener('input', () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(async () => {
      state.query = qInput.value
      if (state.query.trim().length < 2) {
        state.searchResults = null
        searchOverlay.hide()
        sidebarUpdate()
        return
      }
      const results = await search.query(state.query, { limit: 50, suggest: settings.search_fuzzy })
      state.searchResults = results
      const times = new Map(store.list().map((n) => [n.id, n.updatedAt]))
      searchOverlay.update(
        results.map((r) => ({ ...r, updatedAt: times.get(r.id) || Date.now() })),
        state.query
      )
      sidebarUpdate()
    }, 160)
  })

  /* ---------- vista previa, TTS, traducción, exportación ---------- */

  function renderPreview(note) {
    previewEl.innerHTML = renderMarkdown(note.body)
    previewEl.querySelectorAll('a[href^="#nota:"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault()
        const title = decodeURIComponent(a.getAttribute('href').replace('#nota:', ''))
        const target = allNotes().find((n) => normalizeText(n.title) === normalizeText(title))
        if (target) openNote(target.id)
        else toast(`No existe ninguna nota titulada "${title}"`, 'warn')
      })
    })
  }

  $('#btn-preview').addEventListener('click', () => {
    const note = state.currentId ? store.get(state.currentId) : null
    if (!note) return
    state.preview = !state.preview
    previewEl.classList.toggle('hidden', !state.preview)
    editorHost.classList.toggle('hidden', state.preview)
    if (state.preview) renderPreview(note)
    $('#btn-preview').classList.toggle('active', state.preview)
  })

  function stopReading() {
    speaker.stop()
    readingStrip.hidden = true
    readingStrip.textContent = ''
    $('#btn-tts').textContent = '▶ Escuchar'
  }

  $('#btn-tts').addEventListener('click', () => {
    const note = state.currentId ? store.get(state.currentId) : null
    if (!note) return
    if (speaker.speaking) {
      speaker.pause()
      $('#btn-tts').textContent = '▶ Continuar'
      return
    }
    if (!speaker.ready) {
      toast('Este navegador no soporta lectura en voz alta.', 'warn')
      return
    }
    if (readingStrip.hidden === false && $('#btn-tts').textContent.startsWith('▶')) {
      speaker.resume()
      $('#btn-tts').textContent = '⏸ Pausar'
      return
    }
    const plain = String(note.body)
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, _t, alias) => alias || '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[#>*_`~|[\]-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const ok = speaker.speak(plain, {
      onSentence: (index, sentences) => {
        if (index < 0) {
          stopReading()
          return
        }
        readingStrip.hidden = false
        readingStrip.textContent = `🔊 ${sentences[index]}`
      }
    })
    $('#btn-tts').textContent = ok ? '⏸ Pausar' : '▶ Escuchar'
  })

  function openTranslateDialog() {
    const note = state.currentId ? store.get(state.currentId) : null
    if (!note) return
    const dir = `${settings.translate_lang_from}-${settings.translate_lang_to}` === 'en-es' ? 'en-es' : 'es-en'
    openTranslatePanel({
      note,
      dir,
      onCreateCopy: async ({ title, body }) => {
        const created = await store.create({ title, body, tags: [...note.tags], template: note.template })
        toast('Se creó una nota con la traducción (traductor ligero local)', 'ok', 3200)
        openNote(created.id)
      }
    })
  }

  $('#btn-translate').addEventListener('click', openTranslateDialog)

  function doExport(kind) {
    const note = state.currentId ? store.get(state.currentId) : null
    if (!note) return
    const custom = templatesRepo.list()
    const keepDark = !!settings.export_keep_dark
    const tpl = templateById(effectiveTemplateId(kind, settings), custom)
    const related = relatedNotes(model, note.id, { min: settings.link_threshold, max: 5 })
    if (kind === 'html') {
      downloadHtml(note, { templateHtml: tpl.html, related, logo: settings.logo })
      if (keepDark) toast('HTML exportado en modo carbón oscuro', 'ok')
    } else if (kind === 'pdf') {
      if (keepDark) {
        toast('PDF carbón: si el fondo no sale, activa «Gráficos de fondo» en el diálogo de imprimir', 'info', 5000)
      }
      printPdf(note, { templateHtml: tpl.html, related, logo: settings.logo })
    } else if (kind === 'folder') {
      exportNoteToFolder(note)
    } else {
      downloadMarkdown(note)
    }
  }

  $('#btn-export').addEventListener('click', () => exportMenu.classList.toggle('hidden'))
  $('#export-keep-dark').addEventListener('change', (e) => {
    setSetting('export_keep_dark', e.target.checked)
    toast(
      e.target.checked
        ? 'Modo oscuro en exportaciones: activado (carbón)'
        : 'Modo oscuro en exportaciones: desactivado',
      'info',
      1800
    )
  })
  exportMenu.addEventListener('click', (e) => {
    if (e.target.closest('.export-keep-dark') || e.target.closest('.export-keep-hint')) return
    const btn = e.target.closest('[data-export]')
    if (!btn) return
    exportMenu.classList.add('hidden')
    doExport(btn.dataset.export)
  })
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.export-wrap')) exportMenu.classList.add('hidden')
  })

  /* ---------- carpeta local del disco (§6.13) ---------- */

  let folderHandle = null // handle vivo de la carpeta vinculada

  async function refreshFolderLabel() {
    folderHandle = await loadFolderHandle()
    const btn = $('#btn-folder')
    if (!btn) return
    btn.title = folderHandle
      ? `Carpeta vinculada: ${folderHandle.name} (clic para elegir otra e importar)`
      : 'Importar una carpeta de notas (.md/.txt) desde el disco'
  }

  async function importFromFolder() {
    try {
      let imported = 0
      let skipped = 0
      let folderName = ''
      if (fsSupported()) {
        const handle = await pickFolder()
        if (!handle) return
        if (!(await ensurePermission(handle))) {
          toast('Permiso denegado para leer la carpeta', 'warn')
          return
        }
        const res = await importFolder(handle, { createNote: (n) => store.create(n), existing: allNotes() })
        imported = res.imported
        skipped = res.skipped
        folderName = handle.name
      } else {
        const files = await pickFolderFallback()
        if (!files) return
        const res = await importFiles(files, { createNote: (n) => store.create(n), existing: allNotes() })
        imported = res.imported
        skipped = res.skipped
        folderName = files[0]?.webkitRelativePath?.split('/')[0] || 'la carpeta'
      }
      toast(
        imported || skipped
          ? `Carpeta "${folderName}": ${imported} notas importadas${skipped ? ` · ${skipped} ya estaban` : ''}`
          : `La carpeta "${folderName}" no contiene archivos .md/.txt`,
        imported ? 'ok' : 'info',
        4500
      )
      refreshFolderLabel()
    } catch (err) {
      if (err?.name === 'AbortError') return // el usuario cerró el diálogo
      toast('No se pudo abrir la carpeta del disco', 'warn', 4200)
    }
  }

  $('#btn-folder').addEventListener('click', importFromFolder)

  /** Escritura silenciosa durante el autoguardado (solo con permiso vigente). */
  async function saveNoteToLinkedFolder({ title, body }) {
    if (!folderHandle || !(await hasPermission(folderHandle))) return
    try {
      await writeNoteToFolder(folderHandle, { title, body })
    } catch {
      /* el disco no debe interrumpir el autoguardado */
    }
  }

  /** «Guardar en carpeta (.md)» del menú Exportar: pide permiso si falta. */
  async function exportNoteToFolder(note) {
    if (!fsSupported()) {
      toast('Tu navegador no permite escribir en carpetas; usa Chrome, Edge u Opera.', 'warn', 5000)
      return
    }
    try {
      let handle = folderHandle || (await pickFolder())
      if (!handle) return
      if (!(await ensurePermission(handle))) {
        toast('Permiso denegado para escribir en la carpeta', 'warn')
        return
      }
      folderHandle = handle
      const name = await writeNoteToFolder(handle, note)
      toast(`Guardada en "${handle.name}" como ${name}`, 'ok', 4200)
      refreshFolderLabel()
    } catch (err) {
      if (err?.name === 'AbortError') return
      toast('No se pudo guardar en la carpeta', 'warn', 4200)
    }
  }

  /* ---------- nueva nota, ajustes, plantillas ---------- */

  $('#btn-new').addEventListener('click', () => {
    openNewNoteDialog(async (tpl) => {
      const created = await store.create({
        title: tpl.id === 'vacio' ? 'Nota sin título' : tpl.name,
        body: tpl.body,
        tags: [...tpl.tags],
        template: tpl.id
      })
      openNote(created.id)
      editor.focus()
    })
  })

  function openSettingsDialog() {
    openSettings({
      settings,
      customTemplates: templatesRepo.list(),
      speaker,
      store,
      dbSizeText: '…',
      onSet: (key, value) => setSetting(key, value),
      onReset: async () => {
        await settingsRepo.reset(DEFAULT_SETTINGS)
        settings = { ...DEFAULT_SETTINGS }
        applyAppearance()
        renderRail()
        toast('Ajustes restablecidos', 'ok')
      },
      onOpenTemplateEditor: () =>
        openTemplateEditor({
          templates: templatesRepo.list(),
          currentNote: state.currentId ? store.get(state.currentId) : null,
          onChange: {
            save: async (tpl) => templatesRepo.save(tpl),
            remove: async (id) => templatesRepo.remove(id),
            list: async () => templatesRepo.list()
          }
        })
    })
    estimateDbSize().then((mb) => {
      const el = document.querySelector('.settings-overlay #set-db-size')
      if (el) el.textContent = `Tamaño de los datos: ${mb} MB (IndexedDB: ${store.usesIndexedDB ? 'sí' : 'no disponible en este navegador'})`
    })
  }

  $('#btn-settings').addEventListener('click', openSettingsDialog)

  /* ---------- vistas y routing hash ---------- */

  function switchView(view, { updateHash = true } = {}) {
    state.view = view
    viewNotes.classList.toggle('hidden', view !== 'notes')
    viewGraph.classList.toggle('hidden', view !== 'graph')
    viewStats.classList.toggle('hidden', view !== 'stats')
    root.querySelectorAll('.view-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view))
    if (view === 'graph') graphView.refresh()
    if (view === 'stats') renderStats(viewStats, allNotes())
    if (view === 'notes' && speaker.speaking) stopReading()
    if (updateHash) {
      const name = view === 'notes' ? 'editor' : view
      if (location.hash !== `#/${name}`) location.hash = `#/${name}`
    }
  }

  root.querySelectorAll('.view-btn').forEach((b) =>
    b.addEventListener('click', () => switchView(b.dataset.view))
  )

  function applyHash() {
    const h = location.hash || '#/editor'
    if (h === '#/settings') {
      switchView('notes', { updateHash: false })
      openSettingsDialog()
      return
    }
    const view = VIEW_BY_HASH[h] || 'notes'
    switchView(view, { updateHash: false })
  }

  window.addEventListener('hashchange', applyHash)

  /* ---------- atajos de teclado ---------- */

  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    if (mod && !e.shiftKey && !e.altKey && key === 's') {
      e.preventDefault()
      flushSave()
    } else if (mod && !e.shiftKey && !e.altKey && key === 'k') {
      e.preventDefault()
      qInput.focus()
      qInput.select()
    } else if (mod && e.altKey && key === 'n') {
      e.preventDefault()
      $('#btn-new').click()
    } else if (mod && key === ',') {
      e.preventDefault()
      openSettingsDialog()
    } else if (mod && e.shiftKey && key === 'h') {
      e.preventDefault()
      openFindReplace({
        getNotes: allNotes,
        onApply: async (changes) => {
          for (const c of changes) await store.update(c.id, { title: c.title, body: c.body })
        }
      })
    }
  })

  /* ---------- arranque ---------- */

  applyAppearance()
  refreshFolderLabel()
  applyHash()
  sidebarUpdate()
  await ensureSeeded(store, SEED_NOTES)
  rebuildIndex()
  refreshModel()
  const lastId = settings.open_last_note ? settingsRepo.get('last_note_id') : null
  const startId = (lastId && store.get(lastId) && lastId) || store.list()[0]?.id
  if (startId) openNote(startId)
  else setNoNoteOpen()
}
