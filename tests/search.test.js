import { describe, it, expect, beforeEach } from 'vitest'
import { NoteSearch, makeSnippet, highlightTerms } from '../src/core/search.js'
import { SEED_NOTES } from '../src/data/seed.js'

describe('Búsqueda con FlexSearch', () => {
  let search
  const notes = SEED_NOTES.map((n, i) => ({ ...n, id: 'nota' + i }))

  beforeEach(() => {
    search = new NoteSearch()
    search.rebuild(notes)
  })

  it('encuentra la nota correcta por contenido', async () => {
    const res = await search.query('metformina')
    expect(res.length).toBeGreaterThan(0)
    expect(res[0].id).toBe('nota3') // Pastillas y citas del doctor
    expect(res[0].title).toBe('Pastillas y citas del doctor')
  })

  it('da prioridad al título (receta primero por la palabra receta)', async () => {
    const res = await search.query('receta')
    expect(res[0].id).toBe('nota1')
  })

  it('es insensible a mayúsculas y acentos', async () => {
    const res = await search.query('MOLE')
    expect(res.length).toBeGreaterThan(1)
    const res2 = await search.query('mole negro')
    expect(res2.length).toBeGreaterThan(0)
  })

  it('consulta vacía devuelve []', async () => {
    expect(await search.query('')).toEqual([])
    expect(await search.query('   ')).toEqual([])
  })

  it('sin resultados devuelve [] (no lanza)', async () => {
    expect(await search.query('xyzzyplutonio')).toEqual([])
  })

  it('los snippets resaltan el término con <mark> y sin HTML peligroso', () => {
    const s = makeSnippet('El mole negro lleva chocolate y almendras', 'chocolate')
    expect(s).toContain('<mark>chocolate</mark>')
    const peligroso = makeSnippet('texto <script>alert(1)</script> con chocolate', 'script')
    expect(peligroso).not.toContain('<script>')
    expect(peligroso).toContain('&lt;')
    expect(peligroso).toContain('<mark>script</mark>')
  })

  it('snippet de nota vacía devuelve cadena vacía', () => {
    expect(makeSnippet('', 'x')).toBe('')
    expect(makeSnippet(null, 'x')).toBe('')
  })

  it('elimina notas del índice', async () => {
    search.remove('nota3')
    const res = await search.query('metformina')
    expect(res.find((r) => r.id === 'nota3')).toBeUndefined()
  })

  it('highlightTerms no permite inyección a través del término', () => {
    const out = highlightTerms('hola <b>mundi</b>', ['<b>mundi</b>'])
    expect(out).not.toContain('<b>mundi</b>')
    expect(out).toContain('&lt;b&gt;mundi&lt;/b&gt;')
  })

  it('RINDIMIENTO: reindexar y buscar en 500 notas', async () => {
    const many = Array.from({ length: 500 }, (_, i) => ({
      id: 'n' + i,
      title: `Nota ${i}`,
      body: `contenido número ${i} con palabras comunes de prueba para el índice`
    }))
    const t0 = performance.now()
    search.rebuild(many)
    await search.query('número 250')
    expect(performance.now() - t0).toBeLessThan(3000)
  })
})
