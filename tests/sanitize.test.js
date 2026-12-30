import { describe, it, expect } from 'vitest'
import { renderMarkdown, wikiToMarkdown, extractWikiLinks, escapeHtml } from '../src/core/sanitize.js'

describe('Sanitización anti-XSS y Markdown', () => {
  it('elimina <script> del HTML renderizado', () => {
    const html = renderMarkdown('<script>alert("hack")</script>\n\n**hola**')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('alert')
    expect(html).toContain('<strong>hola</strong>')
    // incluso pegado sin línea en blanco (bloque HTML), el script desaparece
    const html2 = renderMarkdown('<script>alert(1)</script>**hola**')
    expect(html2).not.toContain('<script')
    expect(html2).not.toContain('alert')
  })

  it('elimina atributos de evento (onerror, onclick…)', () => {
    const html = renderMarkdown('<img src="x" onerror="alert(1)"> texto')
    expect(html).not.toContain('onerror')
    const html2 = renderMarkdown('<div onclick="alert(1)">contenido</div>')
    expect(html2).not.toContain('onclick')
  })

  it('elimina URIs javascript:', () => {
    const html = renderMarkdown('[pincha aquí](javascript:alert(1))')
    expect(html).not.toContain('javascript:')
  })

  it('conserva Markdown legítimo (negritas, listas, tablas, enlaces)', () => {
    const html = renderMarkdown('# Título\n\n- **uno**\n- *dos*\n\n[enlace](https://ejemplo.com)')
    expect(html).toContain('<h1>Título</h1>')
    expect(html).toContain('<strong>uno</strong>')
    expect(html).toContain('<em>dos</em>')
    expect(html).toContain('href="https://ejemplo.com"')
  })

  it('renderiza tablas (GFM) de las notas de salud', () => {
    const html = renderMarkdown('| Medicina | Dosis |\n| --- | --- |\n| Metformina | 850 mg |')
    expect(html).toContain('<table>')
    expect(html).toContain('Metformina')
  })

  it('nota vacía renderiza sin errores', () => {
    expect(renderMarkdown('')).toBe('')
    expect(renderMarkdown(null)).toBe('')
  })

  it('convierte enlaces [[wiki]] en enlaces internos', () => {
    const md = wikiToMarkdown('mira [[Receta de mole negro]] y [[Pastillas y citas del doctor|las pastillas]]')
    expect(md).toContain('[Receta de mole negro](#nota:Receta%20de%20mole%20negro)')
    expect(md).toContain('[las pastillas](#nota:Pastillas%20y%20citas%20del%20doctor)')
    const html = renderMarkdown('ve [[Receta de mole negro]]')
    expect(html).toContain('#nota:Receta%20de%20mole%20negro')
  })

  it('extractWikiLinks devuelve títulos únicos y soporta alias', () => {
    const links = extractWikiLinks('[[A]] y [[B|alias b]] y otra vez [[A]]')
    expect(links).toEqual(['A', 'B'])
  })

  it('texto sin enlaces devuelve []', () => {
    expect(extractWikiLinks('texto normal')).toEqual([])
    expect(extractWikiLinks('')).toEqual([])
  })

  it('escapeHtml cubre los cinco caracteres peligrosos', () => {
    expect(escapeHtml('<div class="x">&\'')).toBe(
      '&lt;div class=&quot;x&quot;&gt;&amp;&#39;'
    )
    expect(escapeHtml(null)).toBe('')
  })

  it('RINDIMIENTO: renderiza una nota de 10 000 palabras sin colgarse', () => {
    const largo = 'palabra '.repeat(10000)
    const t0 = performance.now()
    const html = renderMarkdown(largo)
    expect(html.length).toBeGreaterThan(1000)
    expect(performance.now() - t0).toBeLessThan(6000)
  })
})
