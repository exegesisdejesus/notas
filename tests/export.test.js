// Exportación con «mantener modo oscuro» (plantilla Carbón):
// fondo carbón muy oscuro, texto gris carbón jerarquizado con el MISMO tono
// (solo cambia la intensidad: h1 el más intenso bajando hasta h6) y el gris
// del párrafo uniforme durante todo el texto.

import { describe, it, expect } from 'vitest'
import {
  TPL_CARBON,
  BUILTIN_TEMPLATES,
  templateById,
  effectiveTemplateId,
  renderTemplate,
  buildVars
} from '../src/core/exportTemplate.js'

function hexToRgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

/** Luminancia relativa WCAG de un color #rrggbb. */
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Extrae las variables CSS del bloque :root de la plantilla Carbón. */
function carbonVars() {
  const vars = {}
  const re = /--([\w-]+):\s*(#[0-9a-fA-F]{6})/g
  let m
  const root = TPL_CARBON.slice(TPL_CARBON.indexOf(':root'), TPL_CARBON.indexOf('}', TPL_CARBON.indexOf(':root')))
  while ((m = re.exec(root))) vars[m[1]] = m[2].toLowerCase()
  return vars
}

describe('Plantilla Carbón (mantener modo oscuro)', () => {
  it('está incluida de fábrica y es seleccionable', () => {
    const carbon = BUILTIN_TEMPLATES.find((t) => t.id === 'carbon')
    expect(carbon).toBeTruthy()
    expect(carbon.name).toMatch(/Carbón/)
    expect(templateById('carbon').html).toBe(TPL_CARBON)
  })

  it('el fondo es carbón muy oscuro (luminancia < 0.01)', () => {
    const v = carbonVars()
    expect(luminance(v.bg)).toBeLessThan(0.01)
  })

  it('h1 es el más intenso y baja estrictamente hasta h6 (mismo tono, solo intensidad)', () => {
    const v = carbonVars()
    const levels = [v['ink-h1'], v['ink-h2'], v['ink-h3'], v['ink-h4'], v['ink-h5'], v['ink-h6']]
    for (let i = 0; i < 5; i++) {
      expect(luminance(levels[i])).toBeGreaterThan(luminance(levels[i + 1]))
    }
    // legibilidad: hasta el h6 supera 4.5:1 de contraste sobre el fondo
    for (const c of levels) {
      const ratio = (luminance(c) + 0.05) / (luminance(v.bg) + 0.05)
      expect(ratio).toBeGreaterThan(4.5)
    }
  })

  it('todo el texto usa el MISMO tono de gris carbón (familia fría, sin colorines)', () => {
    const v = carbonVars()
    const grays = [
      v.bg, v['bg-2'], v.line, v['ink-h1'], v['ink-h2'], v['ink-h3'],
      v['ink-h4'], v['ink-h5'], v['ink-h6'], v['ink-body'], v['ink-dim'], v['ink-link']
    ]
    for (const hex of grays) {
      const [r, g, b] = hexToRgb(hex)
      // gris frío: el azul nunca es menor que el rojo y el tinte es sutil
      expect(b).toBeGreaterThanOrEqual(r)
      expect(b - r).toBeLessThanOrEqual(24)
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(24)
    }
  })

  it('el párrafo conserva un único gris en todo el texto (una sola tinta de cuerpo)', () => {
    const v = carbonVars()
    // el CSS aplica --ink-body a p, li, td y blockquote: mismo valor
    expect(v['ink-body']).toBe('#9aa2ad')
    expect(TPL_CARBON).toContain('.content p, .content li, .content td, .content blockquote p { color: var(--ink-body); }')
    expect(TPL_CARBON).toMatch(/body \{ color: var\(--ink-body\)/)
    // y no hay ninguna otra tinta de párrafo distinta en .content
    const contentBlock = TPL_CARBON.slice(
      TPL_CARBON.indexOf('<div class="content">'),
      TPL_CARBON.indexOf('<div class="links">') > -1 ? TPL_CARBON.indexOf('<div class="links">') : undefined
    )
    expect(contentBlock).not.toMatch(/color:\s*#/)
  })

  it('el PDF conserva el fondo carbón: print-color-adjust exact y @page A4', () => {
    expect(TPL_CARBON).toContain('print-color-adjust: exact')
    expect(TPL_CARBON).toContain('-webkit-print-color-adjust: exact')
    expect(TPL_CARBON).toContain('background: var(--bg);')
    expect(TPL_CARBON).toMatch(/@page \{ size: A4/)
    // en impresión el fondo carbón sigue presente
    const printBlock = TPL_CARBON.slice(TPL_CARBON.indexOf('@media print'))
    expect(printBlock).toContain('background: var(--bg)')
  })

  it('renderiza una nota completa con variables', () => {
    const note = {
      title: 'Carta <script>alert(1)</script>',
      body: '# Título interno\n\nPárrafo con **negritas** y [[Otra nota|enlace]].',
      tags: ['viaje']
    }
    const html = renderTemplate(TPL_CARBON, buildVars(note, { related: [{ title: 'Otra nota' }] }))
    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('<h1>Carta &lt;script&gt;')
    expect(html).toContain('<div class="content">')
    expect(html).toContain('Notas relacionadas')
    expect(html).toContain('Otra nota')
    // el XSS via título no llega crudo
    expect(html).not.toContain('<script>alert(1)</script>')
  })
})

describe('effectiveTemplateId («mantener modo oscuro»)', () => {
  const base = { export_keep_dark: false, export_template_html: 'light', export_template_pdf: 'dark' }

  it('con la casilla activa, HTML y PDF salen SIEMPRE en Carbón', () => {
    expect(effectiveTemplateId('html', { ...base, export_keep_dark: true })).toBe('carbon')
    expect(effectiveTemplateId('pdf', { ...base, export_keep_dark: true })).toBe('carbon')
    // aunque la plantilla elegida sea otra
    expect(effectiveTemplateId('html', { export_keep_dark: true, export_template_html: 'light' })).toBe('carbon')
  })

  it('sin la casilla, respeta la plantilla elegida de cada formato', () => {
    expect(effectiveTemplateId('html', base)).toBe('light')
    expect(effectiveTemplateId('pdf', base)).toBe('dark')
  })

  it('Markdown no se ve afectado y los valores vacíos caen a «dark»', () => {
    expect(effectiveTemplateId('md', { ...base, export_keep_dark: true })).toBe('light')
    expect(effectiveTemplateId('html', {})).toBe('dark')
    expect(effectiveTemplateId('pdf', {})).toBe('dark')
  })

  it('la plantilla «Carbón» también se puede elegir a mano como plantilla fija', () => {
    expect(effectiveTemplateId('pdf', { export_keep_dark: false, export_template_pdf: 'carbon' })).toBe('carbon')
    expect(templateById('carbon').id).toBe('carbon')
  })
})
