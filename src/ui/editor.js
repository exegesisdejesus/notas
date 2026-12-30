// Editor Markdown sobre CodeMirror 6:
// - numeración de líneas, historial, envoltura de líneas
// - tema claro/oscuro sincronizado con la app
// - autocompletado de [[enlaces]] con los títulos de las demás notas

import {
  EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection,
  rectangularSelection, crosshairCursor
} from '@codemirror/view'
import { EditorState, Compartment } from '@codemirror/state'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { search, searchKeymap, openSearchPanel } from '@codemirror/search'
import { markdown } from '@codemirror/lang-markdown'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { autocompletion } from '@codemirror/autocomplete'
import { tags as t } from '@lezer/highlight'
import { normalizeText } from '../core/tfidf.js'

function makeHighlight(dark) {
  return HighlightStyle.define([
    { tag: t.heading, fontWeight: '700', color: dark ? '#f5c98a' : '#7c2d12' },
    { tag: t.heading1, fontSize: '1.4em', fontWeight: '700' },
    { tag: t.heading2, fontSize: '1.2em', fontWeight: '700' },
    { tag: t.strong, fontWeight: '700', color: dark ? '#e8964e' : '#b45309' },
    { tag: t.emphasis, fontStyle: 'italic' },
    { tag: t.strikethrough, textDecoration: 'line-through' },
    { tag: t.link, color: dark ? '#7cc5b8' : '#0f766e', textDecoration: 'underline' },
    { tag: t.url, color: dark ? '#8ab4f8' : '#1d4ed8' },
    { tag: t.quote, color: dark ? '#a8a29e' : '#57534e', fontStyle: 'italic' },
    { tag: t.processingInstruction, color: dark ? '#94877a' : '#a8a29e' },
    { tag: t.list, color: dark ? '#e8964e' : '#b45309' },
    { tag: t.meta, color: dark ? '#7c8f6b' : '#4d7c0f' }
  ])
}

function makeTheme(dark) {
  return EditorView.theme({
    '&': {
      color: dark ? '#e7e0d4' : '#292524',
      backgroundColor: dark ? '#191614' : '#fffdf8'
    },
    '.cm-content': {
      caretColor: dark ? '#e8964e' : '#b45309',
      fontFamily: "'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: dark ? '#e8964e' : '#b45309', borderLeftWidth: '2px' },
    '.cm-gutters': {
      backgroundColor: dark ? '#141210' : '#f8f4ec',
      color: dark ? '#5f564c' : '#b8ab97',
      border: 'none'
    },
    '.cm-activeLine': { backgroundColor: dark ? '#211d1a' : '#faf3e5' },
    '.cm-activeLineGutter': { backgroundColor: dark ? '#211d1a' : '#f3ead9', color: dark ? '#e8964e' : '#b45309' },
    '.cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: dark ? '#4a3a26' : '#f2d9ac'
    },
    '.cm-tooltip': {
      backgroundColor: dark ? '#211d1a' : '#fffdf8',
      border: `1px solid ${dark ? '#3a332c' : '#e2d5be'}`,
      color: dark ? '#e7e0d4' : '#292524'
    },
    '.cm-tooltip-autocomplete ul li[aria-selected]': {
      backgroundColor: dark ? '#4a3a26' : '#f2d9ac',
      color: dark ? '#fff' : '#1c1917'
    },
    '.cm-panels': { backgroundColor: dark ? '#141210' : '#f8f4ec', color: dark ? '#e7e0d4' : '#292524' }
  }, { dark })
}

const FONT_STACKS = {
  monospace: "'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  serif: "Georgia, 'Noto Serif', 'Times New Roman', serif",
  sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', sans-serif"
}

export function createEditor(parent, {
  onChange = null,
  theme = 'dark',
  fontSize = 16,
  fontFamily = 'monospace',
  titles = () => []
} = {}) {
  const themeComp = new Compartment()
  const fontComp = new Compartment()
  const fontTheme = () =>
    EditorView.theme({
      '&': {
        fontSize: `${fontSize}px`,
        fontFamily: FONT_STACKS[fontFamily] || FONT_STACKS.monospace
      }
    })

  const wikiSource = (context) => {
    const before = context.matchBefore(/\[\[[^\]\n]*$/)
    if (!before && context.explicit) {
      // también autocompletar al escribir [[ sin más contexto
    }
    if (!before) return null
    const typed = before.text.replace(/^\[\[/, '').toLowerCase()
    const options = titles()
      .filter((t) => normalizeText(t).includes(normalizeText(typed)))
      .slice(0, 8)
      .map((t) => ({ label: t, apply: `[[${t}]]`, type: 'text' }))
    return { from: before.from, options, validFor: /^\[\[[^\]\n]*$/ }
  }

  const buildExtensions = () => [
    lineNumbers(),
    highlightActiveLine(),
    drawSelection(),
    rectangularSelection(),
    crosshairCursor(),
    history(),
    // Ctrl+H: buscar/reemplazar dentro de la nota (§6.1); Ctrl+F sigue disponible
    keymap.of([
      { key: 'Mod-h', run: openSearchPanel },
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap
    ]),
    search({ top: true }),
    markdown(),
    EditorView.lineWrapping,
    autocompletion({ override: [wikiSource], icons: false }),
    themeComp.of(makeTheme(theme === 'dark')),
    fontComp.of(fontTheme()),
    EditorView.updateListener.of((update) => {
      if (update.docChanged && onChange) onChange(update.state.doc.toString())
    })
  ]

  const view = new EditorView({
    parent,
    state: EditorState.create({ doc: '', extensions: buildExtensions() })
  })

  return {
    view,
    setText(text, { resetHistory = false } = {}) {
      const current = view.state.doc.toString()
      if (current === text) return
      if (resetHistory) {
        view.setState(EditorState.create({ doc: text, extensions: buildExtensions() }))
      } else {
        view.dispatch({ changes: { from: 0, to: current.length, insert: text } })
      }
    },
    getText() {
      return view.state.doc.toString()
    },
    setTheme(next) {
      view.dispatch({ effects: themeComp.reconfigure(makeTheme(next === 'dark')) })
    },
    setFontSize(px) {
      fontSize = px
      view.dispatch({ effects: fontComp.reconfigure(fontTheme()) })
    },
    setFontFamily(family) {
      fontFamily = family
      view.dispatch({ effects: fontComp.reconfigure(fontTheme()) })
    },
    focus() {
      view.focus()
    }
  }
}
