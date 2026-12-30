// Sesión de la nota abierta: apertura, autoguardado (2 s, §6.1) con pipeline
// (etiquetas YAKE que solo se agregan, notas [[wiki]] nuevas, categorías),
// estadísticas (§6.6), vista previa y panel derecho (§6.2, §6.3).

import { mergedTags, missingWikiTargets } from '../core/pipeline.js'
import { noteCategories } from '../core/graph.js'
import { suggestTags } from '../core/yake.js'
import { relatedNotes, normalizeText } from '../core/tfidf.js'
import { extractWikiLinks, renderMarkdown } from '../core/sanitize.js'
import { wordCount, titleFromBody } from '../core/store.js'
import { createRail } from './rail.js'
import { toast } from './toast.js'

export function createNoteSession({
  store,
  editor,
  titleInput,
  els,
  settings,
  settingsRepo,
  getModel,
  allNotes,
  onFilterTag,
  onStopReading,
  onNoteOpened
}) {
  const state = { currentId: null, preview: false }
  let saveTimer = null
  let railTimer = null
  let statsTimer = null
  let categoryTimer = null
  let suppress = false

  const rail = createRail(els.rail, {
    onOpen: (id) => openNote(id),
    onFilterTag,
    onAddTag: addManualTag,
    onRemoveTag: removeTag
  })

  const currentId = () => state.currentId
  const isPreview = () => state.preview

  function setNoNoteOpen() {
    state.currentId = null
    titleInput.value = ''
    editor.setText('', { resetHistory: true })
    els.editorHost.classList.add('hidden')
    els.preview.classList.add('hidden')
    els.preview.classList.remove('markdown-body')
    state.preview = false
    els.empty.classList.remove('hidden')
    els.saveState.textContent = ''
    els.stats.textContent = ''
    rail.update({ note: null })
    onStopReading?.()
  }

  function openNote(id) {
    const note = store.get(id)
    if (!note) return
    onStopReading?.()
    state.currentId = id
    suppress = true
    titleInput.value = note.title
    editor.setText(note.body, { resetHistory: true })
    suppress = false
    els.empty.classList.add('hidden')
    els.editorHost.classList.remove('hidden')
    if (state.preview) renderPreview(note)
    updateStats(note.body)
    renderRail()
    settingsRepo.set('last_note_id', id)
    onNoteOpened?.(note)
  }

  // ---------- autoguardado (2 s tras el último golpe de tecla, §6.1) ----------

  function queueSave() {
    if (!state.currentId) return
    if (!settings().autosave) {
      els.saveState.textContent = 'Autoguardado desactivado (Ctrl+S para guardar)'
      els.saveState.dataset.state = 'saving'
      return
    }
    els.saveState.textContent = 'Guardando…'
    els.saveState.dataset.state = 'saving'
    clearTimeout(saveTimer)
    saveTimer = setTimeout(flushSave, 2000)
  }

  async function flushSave() {
    if (!state.currentId) return
    clearTimeout(saveTimer)
    const note = store.get(state.currentId)
    if (!note) return
    const body = editor.getText()
    // Título automático: la primera línea con texto se convierte en el nombre
    // de la nota en cada autoguardado (igual que en app.js).
    let title = titleInput.value
    if (settings().title_from_first_line) {
      const auto = titleFromBody(body)
      if (auto) {
        title = auto
        if (titleInput.value !== auto) titleInput.value = auto
      }
    }
    const tags = mergedTags({ ...note, title, body }, { tagsMax: settings().tags_max })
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
    if (settings().recalc_categories_on_save) queueCategoryRecalc()
    els.saveState.textContent = `Guardado ✓ ${new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}`
    els.saveState.dataset.state = 'saved'
  }

  function queueCategoryRecalc() {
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

  // ---------- estadísticas (§6.6): 5 métricas con debounce 300 ms ----------

  function updateStats(text) {
    clearTimeout(statsTimer)
    statsTimer = setTimeout(() => {
      const body = String(text || '')
      const words = wordCount(body)
      const unique = new Set((body.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])).size
      const sentences = (body.match(/[.!?;\n]+/g) || []).length || (words ? 1 : 0)
      const avg = sentences ? Math.round((words / sentences) * 10) / 10 : 0
      const minutes = Math.max(words ? 1 : 0, Math.round(words / 200))
      els.stats.textContent = words
        ? `${words} palabras · ${body.length} caracteres · ${minutes} min lectura · ${unique} únicas · ${avg} por frase`
        : ''
    }, 300)
  }

  // ---------- panel derecho (§6.2, §6.3) ----------

  function renderRail() {
    const note = state.currentId ? store.get(state.currentId) : null
    if (!note) {
      rail.update({ note: null })
      return
    }
    const s = settings()
    const suggested = suggestTags(note.body, { top: 4 }).filter((t) => !note.tags.includes(t))
    const byTitle = new Map(allNotes().map((n) => [normalizeText(n.title), n]))
    const rows = []
    for (const title of extractWikiLinks(note.body)) {
      const target = byTitle.get(normalizeText(title))
      if (target && target.id !== note.id && !rows.some((r) => r.id === target.id)) {
        rows.push({ id: target.id, title: target.title, kind: 'wiki', sim: 1, sharedTerms: [] })
      }
    }
    for (const r of relatedNotes(getModel(), note.id, { min: s.link_threshold, max: s.link_topk })) {
      if (!rows.some((x) => x.id === r.id)) rows.push({ ...r, kind: 'sim' })
    }
    rail.update({ note, suggested, related: rows.slice(0, s.link_topk), category: { category: note.category, color: null } })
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

  // ---------- vista previa ----------

  function renderPreview(note) {
    els.preview.innerHTML = renderMarkdown(note.body)
    els.preview.querySelectorAll('a[href^="#nota:"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault()
        const title = decodeURIComponent(a.getAttribute('href').replace('#nota:', ''))
        const target = allNotes().find((n) => normalizeText(n.title) === normalizeText(title))
        if (target) openNote(target.id)
        else toast(`No existe ninguna nota titulada "${title}"`, 'warn')
      })
    })
  }

  function togglePreview() {
    const note = state.currentId ? store.get(state.currentId) : null
    if (!note) return state.preview
    state.preview = !state.preview
    els.preview.classList.toggle('hidden', !state.preview)
    els.editorHost.classList.toggle('hidden', state.preview)
    if (state.preview) {
      els.preview.classList.add('markdown-body')
      renderPreview(note)
    }
    return state.preview
  }

  /** Conecta los eventos del editor con el guardado y las sugerencias. */
  function editorEvents(text) {
    if (suppress) return
    queueSave()
    updateStats(text)
    clearTimeout(railTimer)
    railTimer = setTimeout(renderRail, 900)
  }

  return {
    currentId, isPreview, openNote, setNoNoteOpen,
    queueSave, flushSave, updateStats, renderRail, togglePreview, editorEvents
  }
}
