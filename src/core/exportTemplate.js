// Plantillas de exportación (spec §6.9 y §8): variables {{...}}, condicionales
// {{#if ...}}...{{/if}} y render client-side. Las plantillas son HTML completos.

import { renderMarkdown, escapeHtml } from './sanitize.js'
import { wordCount } from './store.js'

/** Fecha en formato largo es-MX: "19 de diciembre de 2026". */
export function formatDate(ts = Date.now()) {
  const d = new Date(ts)
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return `${d.getDate()} de ${meses[d.getMonth()]} de ${d.getFullYear()}`
}

function getPath(vars, path) {
  return String(path || '')
    .split('.')
    .reduce((acc, k) => (acc == null ? undefined : acc[k]), vars)
}

/** Sustituye variables {{a.b}} y condicionales {{#if a}}…{{/if}} / {{#if !a}}. */
export function renderTemplate(tpl, vars = {}) {
  let out = String(tpl || '')
  out = out.replace(
    /\{\{#if\s+([\w.]+)\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_m, path, inner) => (getPath(vars, path) ? inner : '')
  )
  out = out.replace(
    /\{\{#if\s+!([\w.]+)\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_m, path, inner) => (getPath(vars, path) ? '' : inner)
  )
  out = out.replace(/\{\{([\w.]+)\}\}/g, (_m, path) => {
    const v = getPath(vars, path)
    return v == null ? '' : String(v)
  })
  return out
}

/** Variables listas para la plantilla, a partir de una nota y su contexto. */
export function buildVars(note, { related = [], logo = null } = {}) {
  const body = String(note.body || '')
  const words = wordCount(body)
  const unique = new Set((body.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])).size
  const reading = Math.max(words ? 1 : 0, Math.round(words / 200))
  return {
    title: escapeHtml(note.title || 'Nota sin título'),
    body: renderMarkdown(body),
    body_raw: escapeHtml(body),
    tags: (note.tags || []).map((t) => `<span>${escapeHtml(t)}</span>`).join(''),
    date: formatDate(),
    links: related.map((r) => `<li>${escapeHtml(r.title)}</li>`).join(''),
    logo: logo || '',
    stats: { word_count: words, chars: body.length, unique, reading_time: reading }
  }
}

export const TPL_DARK = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{title}}</title>
<style>
  @page { size: A4; margin: 2cm; }
  body { background: #0d1117; color: #e6edf3; font-family: system-ui, sans-serif;
         line-height: 1.7; max-width: 800px; margin: 0 auto; padding: 2rem;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { color: #58a6ff; border-bottom: 1px solid #21262d; padding-bottom: 0.5rem; }
  h2 { color: #79c0ff; }
  a { color: #58a6ff; }
  code { background: #161b22; border-radius: 4px; padding: 0.1em 0.35em; }
  pre { background: #161b22; padding: 1em; border-radius: 8px; overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #30363d; padding: 0.5em 0.7em; text-align: left; }
  th { background: #161b22; }
  blockquote { border-left: 3px solid #388bfd; margin: 1em 0; padding: 0.2em 1em; color: #8b949e; }
  .meta { color: #8b949e; font-size: 0.85rem; margin-bottom: 2rem; }
  .tags span { background: #21262d; color: #58a6ff; padding: 2px 8px;
               border-radius: 12px; font-size: 0.75rem; margin-right: 4px; }
  .links { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #21262d; }
  .links a { color: #58a6ff; text-decoration: none; }
  .links li { margin: 0.2em 0; }
  .stats { margin-top: 2rem; color: #8b949e; font-size: 0.75rem; }
  img { max-width: 100%; }
  img.logo { max-height: 60px; float: right; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
{{#if logo}}<img class="logo" src="{{logo}}" alt="logo">{{/if}}
<h1>{{title}}</h1>
<div class="meta">
  {{date}} · {{stats.word_count}} palabras · {{stats.reading_time}} min lectura
</div>
<div class="tags">{{tags}}</div>
<div class="content">{{body}}</div>
{{#if links}}
<div class="links">
  <h2>Notas relacionadas</h2>
  <ul>{{links}}</ul>
</div>
{{/if}}
<div class="stats">Generado con Notas · {{date}}</div>
</body>
</html>`

export const TPL_LIGHT = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{title}}</title>
<style>
  @page { size: A4; margin: 2cm; }
  body { background: #ffffff; color: #24292f; font-family: system-ui, sans-serif;
         line-height: 1.7; max-width: 800px; margin: 0 auto; padding: 2rem; }
  h1 { color: #0969da; border-bottom: 1px solid #d0d7de; padding-bottom: 0.5rem; }
  h2 { color: #0550ae; }
  a { color: #0969da; }
  code { background: #f6f8fa; border: 1px solid #d8dee4; border-radius: 4px; padding: 0.1em 0.35em; }
  pre { background: #f6f8fa; padding: 1em; border-radius: 8px; overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #d0d7de; padding: 0.5em 0.7em; text-align: left; }
  th { background: #f6f8fa; }
  blockquote { border-left: 3px solid #0969da; margin: 1em 0; padding: 0.2em 1em; color: #57606a; }
  .meta { color: #57606a; font-size: 0.85rem; margin-bottom: 2rem; }
  .tags span { background: #ddf4ff; color: #0969da; padding: 2px 8px;
               border-radius: 12px; font-size: 0.75rem; margin-right: 4px; }
  .links { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #d0d7de; }
  .links a { color: #0969da; text-decoration: none; }
  .links li { margin: 0.2em 0; }
  .stats { margin-top: 2rem; color: #57606a; font-size: 0.75rem; }
  img { max-width: 100%; }
  img.logo { max-height: 60px; float: right; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
{{#if logo}}<img class="logo" src="{{logo}}" alt="logo">{{/if}}
<h1>{{title}}</h1>
<div class="meta">
  {{date}} · {{stats.word_count}} palabras · {{stats.reading_time}} min lectura
</div>
<div class="tags">{{tags}}</div>
<div class="content">{{body}}</div>
{{#if links}}
<div class="links">
  <h2>Notas relacionadas</h2>
  <ul>{{links}}</ul>
</div>
{{/if}}
<div class="stats">Generado con Notas · {{date}}</div>
</body>
</html>`

/**
 * Plantilla Carbón («mantener modo oscuro», §6.9–§6.10): fondo carbón muy
 * oscuro y texto en gris carbón jerarquizado — el MISMO tono para todo,
 * cambiando solo la intensidad: h1 el más intenso, bajando hasta h6, y el
 * texto de párrafo conserva un único gris uniforme en todo el documento.
 */
export const TPL_CARBON = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{title}}</title>
<style>
  @page { size: A4; margin: 0; }
  :root {
    color-scheme: dark;
    /* Tono carbón único: misma familia de gris azulado frío, solo cambia la intensidad */
    --bg: #101214;        /* fondo carbón muy oscuro */
    --bg-2: #1a1f24;      /* bloques de código, chips, celdas */
    --line: #2b323a;      /* líneas y bordes (misma familia) */
    --ink-h1: #eff1f4;    /* el encabezado más intenso */
    --ink-h2: #d6dce2;
    --ink-h3: #bdc4cc;
    --ink-h4: #a6aeb7;
    --ink-h5: #8f98a3;
    --ink-h6: #7a8490;
    --ink-body: #9aa2ad;  /* gris del párrafo: el mismo en todo el texto */
    --ink-dim: #7d8691;   /* metadatos y pie (misma familia) */
    --ink-link: #c8cfd7;
  }
  html, body {
    background: var(--bg);
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  body { color: var(--ink-body); font-family: system-ui, sans-serif;
         line-height: 1.7; max-width: 800px; margin: 0 auto; padding: 2rem; }
  h1 { color: var(--ink-h1); border-bottom: 1px solid var(--line); padding-bottom: 0.5rem; }
  h2 { color: var(--ink-h2); }
  h3 { color: var(--ink-h3); }
  h4 { color: var(--ink-h4); }
  h5 { color: var(--ink-h5); }
  h6 { color: var(--ink-h6); }
  /* El texto de párrafo mantiene el mismo gris durante todo el texto */
  .content p, .content li, .content td, .content blockquote p { color: var(--ink-body); }
  a { color: var(--ink-link); }
  code { background: var(--bg-2); border-radius: 4px; padding: 0.1em 0.35em; color: var(--ink-body); }
  pre { background: var(--bg-2); padding: 1em; border-radius: 8px; overflow-x: auto; }
  pre code { color: var(--ink-body); }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid var(--line); padding: 0.5em 0.7em; text-align: left; }
  th { background: var(--bg-2); color: var(--ink-h3); }
  hr { border: none; border-top: 1px solid var(--line); }
  blockquote { border-left: 3px solid #3d4650; margin: 1em 0; padding: 0.2em 1em; }
  .meta { color: var(--ink-dim); font-size: 0.85rem; margin-bottom: 2rem; }
  .tags span { background: var(--bg-2); color: var(--ink-body); border: 1px solid var(--line);
               padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; margin-right: 4px; }
  .links { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--line); }
  .links a { color: var(--ink-link); text-decoration: none; }
  .links li { margin: 0.2em 0; color: var(--ink-body); }
  .links h2 { color: var(--ink-h2); }
  .stats { margin-top: 2rem; color: var(--ink-dim); font-size: 0.75rem; }
  img { max-width: 100%; }
  img.logo { max-height: 60px; float: right; }
  @media print {
    /* PDF: página A4 completamente carbón (sangrado completo) */
    body { max-width: none; margin: 0; padding: 18mm 16mm; background: var(--bg); }
  }
</style>
</head>
<body>
{{#if logo}}<img class="logo" src="{{logo}}" alt="logo">{{/if}}
<h1>{{title}}</h1>
<div class="meta">
  {{date}} · {{stats.word_count}} palabras · {{stats.reading_time}} min lectura
</div>
<div class="tags">{{tags}}</div>
<div class="content">{{body}}</div>
{{#if links}}
<div class="links">
  <h2>Notas relacionadas</h2>
  <ul>{{links}}</ul>
</div>
{{/if}}
<div class="stats">Generado con Notas · {{date}}</div>
</body>
</html>`

/** Plantillas incluidas de fábrica (§8). */
export const BUILTIN_TEMPLATES = [
  { id: 'dark', name: 'Oscura (estilo GitHub)', html: TPL_DARK },
  { id: 'light', name: 'Clara', html: TPL_LIGHT },
  { id: 'carbon', name: 'Carbón (mantener modo oscuro)', html: TPL_CARBON }
]

export function templateById(id, custom = []) {
  return (
    BUILTIN_TEMPLATES.find((t) => t.id === id) ||
    custom.find((t) => t.id === id) ||
    BUILTIN_TEMPLATES[0]
  )
}

/**
 * Plantilla efectiva al exportar: con «mantener modo oscuro» activo, HTML y
 * PDF salen siempre en Carbón aunque la plantilla elegida sea otra.
 */
export function effectiveTemplateId(kind, settings = {}) {
  if ((kind === 'html' || kind === 'pdf') && settings.export_keep_dark) return 'carbon'
  if (kind === 'pdf') return settings.export_template_pdf || 'dark'
  return settings.export_template_html || 'dark'
}
