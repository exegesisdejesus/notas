import { describe, it, expect } from 'vitest'
import { buildGraph, applyLayout, communitySummary, degreesByNote, PALETTE } from '../src/core/graph.js'
import { SEED_NOTES } from '../src/data/seed.js'

describe('Grafo de conocimiento + Louvain', () => {
  const notes = SEED_NOTES.map((n, i) => ({ ...n, id: 'n' + i }))

  it('crea un nodo por nota', () => {
    const g = buildGraph(notes, { minSim: 0.05 })
    expect(g.order).toBe(4)
    for (const n of notes) expect(g.hasNode(n.id)).toBe(true)
  })

  it('crea aristas por los enlaces [[wiki]] entre notas existentes', () => {
    const g = buildGraph(notes, { minSim: 0.99 }) // umbral altísimo: solo wiki
    expect(g.size).toBeGreaterThan(0)
    const receta = notes.find((n) => n.title === 'Receta de mole negro')
    const viaje = notes.find((n) => n.title === 'Viaje a Oaxaca')
    expect(g.hasEdge(receta.id, viaje.id)).toBe(true)
    // el grafo es no dirigido: ambas direcciones son la misma arista
    expect(g.hasEdge(viaje.id, receta.id)).toBe(true)
  })

  it('los enlaces wiki apuntan por título normalizado (mayúsculas/acentos)', () => {
    const g = buildGraph(notes, { minSim: 0.99 })
    const carta = notes.find((n) => n.title === 'Carta para mamá')
    const pastillas = notes.find((n) => n.title === 'Pastillas y citas del doctor')
    expect(g.hasEdge(carta.id, pastillas.id)).toBe(true)
  })

  it('con similitud TF-IDF aparecen más aristas que solo con wiki', () => {
    const gWiki = buildGraph(notes, { minSim: 1.1 })
    const gTodo = buildGraph(notes, { minSim: 0.02 })
    expect(gTodo.size).toBeGreaterThanOrEqual(gWiki.size)
  })

  it('asigna comunidad y color a cada nodo', () => {
    const g = buildGraph(notes, { minSim: 0.02 })
    g.forEachNode((_n, attrs) => {
      expect(Number.isFinite(attrs.community)).toBe(true)
      expect(PALETTE).toContain(attrs.color)
      expect(attrs.size).toBeGreaterThanOrEqual(4)
      expect(attrs.label).toBeTruthy()
    })
  })

  it('applyLayout deja posiciones dentro del lienzo [0..1]', () => {
    const g = buildGraph(notes, { minSim: 0.02 })
    applyLayout(g)
    g.forEachNode((_n, a) => {
      expect(a.x).toBeGreaterThanOrEqual(0)
      expect(a.x).toBeLessThanOrEqual(1)
      expect(a.y).toBeGreaterThanOrEqual(0)
      expect(a.y).toBeLessThanOrEqual(1)
    })
  })

  it('grafos sin aristas no lanzan error (notas sin relación)', () => {
    const sueltas = [
      { id: 'a', title: 'Alpha', body: 'tema alpha', tags: [] },
      { id: 'b', title: 'Beta', body: 'tema beta', tags: [] },
      { id: 'c', title: 'Gamma', body: 'tema gamma', tags: [] }
    ]
    const g = buildGraph(sueltas, { minSim: 0.9 })
    expect(g.order).toBe(3)
    expect(g.size).toBe(0)
    expect(() => applyLayout(g)).not.toThrow()
    expect(communitySummary(g)).toHaveLength(3)
  })

  it('grafo vacío no lanza', () => {
    const g = buildGraph([], {})
    expect(g.order).toBe(0)
    expect(() => applyLayout(g)).not.toThrow()
    expect(communitySummary(g)).toEqual([])
  })

  it('RINDIMIENTO: 60 notas sintéticas con comunidades detectables', () => {
    const temas = {
      cocina: ['receta mole chiles tortilla almendras ajonjolí chocolate desayuno cena cocina'],
      salud: ['doctor pastillas metformina vitamina presion arterial cita laboratorio salud'],
      viaje: ['viaje oaxaca autobús hotel mochila mercado avión vuelo playa ruinas viaje']
    }
    const many = []
    let i = 0
    for (const [tema, palabras] of Object.entries(temas)) {
      for (let k = 0; k < 20; k++) {
        many.push({
          id: 'n' + i++,
          title: `${tema} ${k}`,
          body: `${palabras} ${tema} número ${k} con detalles ${tema} y más ${tema}`
        })
      }
    }
    const t0 = performance.now()
    const g = buildGraph(many, { minSim: 0.09 })
    applyLayout(g)
    const summary = communitySummary(g)
    const ms = performance.now() - t0
    expect(g.order).toBe(60)
    expect(g.size).toBeGreaterThan(0)
    expect(summary.length).toBeGreaterThan(0)
    // las 60 notas deben tener comunidad
    let conComunidad = 0
    g.forEachNode((_n, a) => { if (Number.isFinite(a.community)) conComunidad++ })
    expect(conComunidad).toBe(60)
    expect(ms).toBeLessThan(8000)
  })

  it('degreesByNote cuenta conexiones', () => {
    const g = buildGraph(notes, { minSim: 0.99 })
    const deg = degreesByNote(g)
    const receta = notes.find((n) => n.title === 'Receta de mole negro')
    expect(deg.get(receta.id).degree).toBeGreaterThan(0)
  })
})
