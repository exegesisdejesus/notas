// Herramientas de la nota abierta: lectura en voz alta (TTS, §6.7),
// panel temporal de traducción (§6.8) y exportación con plantillas (§6.9–§6.11).

import { openTranslatePanel } from './translatePanel.js'
import { downloadHtml, printPdf, downloadMarkdown } from './export.js'
import { templateById, effectiveTemplateId } from '../core/exportTemplate.js'
import { relatedNotes } from '../core/tfidf.js'
import { toast } from './toast.js'

function plainForTTS(md) {
  return String(md || '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, _t, alias) => alias || '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|[\]-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function createNoteTools({ store, speaker, getNote, settings, templatesRepo, getModel, els, onCopyCreated }) {
  function stopReading() {
    speaker.stop()
    els.readingStrip.hidden = true
    els.readingStrip.textContent = ''
    els.btnTts.textContent = '▶ Escuchar'
  }

  function toggleTts() {
    const note = getNote()
    if (!note) return
    if (speaker.speaking) {
      speaker.pause()
      els.btnTts.textContent = '▶ Continuar'
      return
    }
    if (!speaker.ready) {
      toast('Este navegador no soporta lectura en voz alta.', 'warn')
      return
    }
    if (els.readingStrip.hidden === false && els.btnTts.textContent.startsWith('▶')) {
      speaker.resume()
      els.btnTts.textContent = '⏸ Pausar'
      return
    }
    const ok = speaker.speak(plainForTTS(note.body), {
      onSentence: (index, sentences) => {
        if (index < 0) {
          stopReading()
          return
        }
        els.readingStrip.hidden = false
        els.readingStrip.textContent = `🔊 ${sentences[index]}`
      }
    })
    els.btnTts.textContent = ok ? '⏸ Pausar' : '▶ Escuchar'
  }

  function openTranslate() {
    const note = getNote()
    if (!note) return
    const s = settings()
    const dir = `${s.translate_lang_from}-${s.translate_lang_to}` === 'en-es' ? 'en-es' : 'es-en'
    openTranslatePanel({
      note,
      dir,
      onCreateCopy: async ({ title, body }) => {
        const created = await store.create({ title, body, tags: [...note.tags], template: note.template })
        toast('Se creó una nota con la traducción (traductor ligero local)', 'ok', 3200)
        onCopyCreated?.(created)
      }
    })
  }

  function doExport(kind) {
    const note = getNote()
    if (!note) return
    const s = settings()
    const custom = templatesRepo.list()
    const tpl = templateById(effectiveTemplateId(kind, s), custom)
    const related = relatedNotes(getModel(), note.id, { min: s.link_threshold, max: 5 })
    if (kind === 'html') downloadHtml(note, { templateHtml: tpl.html, related, logo: s.logo })
    else if (kind === 'pdf') printPdf(note, { templateHtml: tpl.html, related, logo: s.logo })
    else downloadMarkdown(note)
  }

  els.btnTts.addEventListener('click', toggleTts)
  els.btnTranslate.addEventListener('click', openTranslate)
  els.btnExport.addEventListener('click', () => els.exportMenu.classList.toggle('hidden'))
  els.exportMenu.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-export]')
    if (!btn) return
    els.exportMenu.classList.add('hidden')
    doExport(btn.dataset.export)
  })
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.export-wrap')) els.exportMenu.classList.add('hidden')
  })

  return { stopReading, openTranslate }
}
