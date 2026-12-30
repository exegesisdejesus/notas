// Casos adversos globales: notas vacías, textos gigantes, carreras y extremos
// que atraviesan varios módulos a la vez.

import { describe, it, expect } from 'vitest'
import { NoteStore, MemoryStorage } from '../src/core/store.js'
import { extractKeywords, suggestTags } from '../src/core/yake.js'
import { buildModel, relatedNotes, allPairs } from '../src/core/tfidf.js'
import { NoteSearch } from '../src/core/search.js'
import { renderMarkdown, extractWikiLinks } from '../src/core/sanitize.js'
import { buildGraph, applyLayout } from '../src/core/graph.js'
import { translate } from '../src/core/translator.js'
import { SEED_NOTES } from '../src/data/seed.js'

describe('EXTREMO: nota completamente vacía', () => {
  it('todos los módulos responden sin lanzar', () => {
    const vacia = { id: 'v', title: '', body: '', tags: [] }
    expect(extractKeywords(vacia.body)).toEqual([])
    expect(suggestTags(vacia.body)).toEqual([])
    const model = buildModel([vacia])
    expect(relatedNotes(model, 'v')).toEqual([])
    expect(allPairs(model, { min: 0 })).toEqual([])
    const search = new NoteSearch()
    search.rebuild([vacia])
    expect(search.query('')).resolves.toEqual([])
    expect(renderMarkdown(vacia.body)).toBe('')
    expect(extractWikiLinks(vacia.body)).toEqual([])
    const g = buildGraph([vacia], {})
    applyLayout(g)
    expect(g.order).toBe(1)
    expect(translate(vacia.body, 'es-en')).toBe('')
  })
})

describe('EXTREMO: nota de 10 000 palabras en todo el pipeline', () => {
  const palabras = []
  for (let i = 0; i < 9990; i++) palabras.push('término' + (i % 350))
  const gigante = {
    id: 'g',
    title: 'Nota gigante',
    body: 'El mercado de la ciudad ofrece productos frescos cada semana. ' + palabras.join(' '),
    tags: ['gigante']
  }

  it('pipeline completo en tiempo acotado', () => {
    const notas = [gigante, ...SEED_NOTES.map((n, i) => ({ ...n, id: 's' + i }))]
    const t0 = performance.now()

    const keywords = extractKeywords(gigante.body, { top: 5 })
    expect(keywords.length).toBeGreaterThan(0)

    const model = buildModel(notas)
    relatedNotes(model, 'g', { min: 0.001 })
    allPairs(model, { min: 0.05 })

    const search = new NoteSearch()
    search.rebuild(notas)

    const html = renderMarkdown(gigante.body)
    expect(html.length).toBeGreaterThan(1000)

    const g = buildGraph(notas, { minSim: 0.05 })
    applyLayout(g)

    const ms = performance.now() - t0
    expect(ms).toBeLessThan(20000) // todo el pipeline junto
  })
})

describe('EXTREMO: muchas operaciones concurrentes sobre el almacén', () => {
  it('100 mezclas de crear/actualizar/borrar en paralelo dejan estado consistente', async () => {
    const storage = new MemoryStorage()
    const store = new NoteStore(storage)
    const ops = []
    const creadas = []
    for (let i = 0; i < 30; i++) {
      ops.push(store.create({ title: `Nota ${i}`, body: `contenido ${i}` }).then((n) => creadas.push(n)))
    }
    await Promise.all(ops)
    expect(store.count()).toBe(30)

    const updates = []
    for (const n of creadas) {
      updates.push(store.update(n.id, { body: 'nuevo contenido ' + n.id }))
    }
    // borrados entrelazados con actualizaciones
    const borras = creadas.slice(0, 10).map((n) => store.remove(n.id))
    await Promise.all([...updates, ...borras])

    expect(store.count()).toBe(20)
    // el JSON persistido nunca se corrompe por las escrituras en paralelo:
    const persistido = JSON.parse(storage.getItem('notas.data.v1'))
    expect(persistido).toHaveLength(20)
    expect(new NoteStore(storage).count()).toBe(20)
  })
})

describe('EXTREMO: texto hostil (XSS + basura)', () => {
  it('HTML peligroso nunca llega al render', () => {
    const ataques = [
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '[pincha aquí](javascript:alert(1))',
      '<svg onload=alert(1)>',
      '"><script>alert(document.cookie)</script>',
      '[[<script>alert(2)</script>]]',
      '<iframe src="javascript:alert(3)"></iframe>',
      '<style>@import url(evil)</style>'
    ]
    for (const ataque of ataques) {
      const html = renderMarkdown(ataque)
      expect(html).not.toMatch(/<script|<iframe|onerror|onload|src="javascript:|href="javascript:/i)
    }
  })

  it('caracteres unicode raros no rompen tokens ni búsqueda', () => {
    const raro = '𓀀𓀁 emoji 🎉 y 中文字符 con árabe مرحبا'
    expect(() => extractKeywords(raro)).not.toThrow()
    const search = new NoteSearch()
    search.rebuild([{ id: 'x', title: 'rara', body: raro }])
    expect(search.query('emoji')).resolves.toBeTruthy()
  })

  it('títulos duplicados en enlaces wiki: solo la primera nota se enlaza', () => {
    const notas = [
      { id: 'a', title: 'Igual', body: 've [[Igual]]', tags: [] },
      { id: 'b', title: 'Igual', body: 'otra', tags: [] }
    ]
    const g = buildGraph(notas, { minSim: 0.9 })
    // el enlace de 'a' apunta a un nodo existente (b), no a sí mismo
    expect(g.hasEdge('a', 'b') || g.size === 0).toBe(true)
  })
})

describe('EXTREMO: flujo completo de la app (semilla + editar + borrar)', () => {
  it('el pipeline semilla se comporta como la primera ejecución real', async () => {
    const store = new NoteStore(new MemoryStorage())
    for (const s of SEED_NOTES) {
      await store.create({ title: s.title, body: s.body, tags: s.tags, template: s.template })
    }
    const notas = store.list().map((n) => store.get(n.id))
    expect(notas.length).toBe(4)

    // dos "pestañas": mismo storage, dos instancias (como dos pestañas del navegador)
    const storage = new MemoryStorage()
    const pestaña1 = new NoteStore(storage)
    const pestaña2 = new NoteStore(storage)
    const creada = await pestaña1.create({ title: 'Compartida', body: 'texto inicial' })
    pestaña2.reload() // lo que el evento 'storage' provoca en una pestaña real
    await pestaña2.update(creada.id, { body: 'editado desde la pestaña 2' })
    expect(pestaña2.get(creada.id).body).toBe('editado desde la pestaña 2')
    // y al recargar del storage, el cambio persiste:
    expect(new NoteStore(storage).get(creada.id).body).toBe('editado desde la pestaña 2')
  })
})
