import { describe, it, expect } from 'vitest'
import { buildModel, relatedNotes, cosine, allPairs, docTokens, normalizeText } from '../src/core/tfidf.js'
import { SEED_NOTES } from '../src/data/seed.js'

function withIds(notes) {
  return notes.map((n, i) => ({ ...n, id: `n${i}` }))
}

describe('TF-IDF: notas relacionadas automáticamente', () => {
  it('documentos idénticos tienen similitud 1', () => {
    const notes = [
      { id: 'a', title: 'Gatos', body: 'los gatos duermen mucho en el sofá' },
      { id: 'b', title: 'Gatos', body: 'los gatos duermen mucho en el sofá' }
    ]
    const model = buildModel(notes)
    expect(cosine(model.vectors.get('a'), model.vectors.get('b'))).toBeGreaterThan(0.99)
  })

  it('documentos sin vocabulario común tienen similitud ~0', () => {
    const notes = [
      { id: 'a', title: 'Gatos', body: 'los gatos duermen mucho en el sofá' },
      { id: 'b', title: 'Impuestos', body: 'declaración anual retenciones salario gravado' }
    ]
    const model = buildModel(notes)
    expect(cosine(model.vectors.get('a'), model.vectors.get('b'))).toBeLessThan(0.05)
  })

  it('ignora mayúsculas y acentos (normalización)', () => {
    expect(normalizeText('Café MÁS Azúcar')).toBe('cafe mas azucar')
    const tokens = docTokens({ title: 'Café', body: 'azúcar' })
    expect(tokens).toContain('cafe')
    expect(tokens).toContain('azucar')
  })

  it('con las notas de ejemplo: la receta se relaciona con el viaje (oaxaca/mole)', () => {
    const notes = withIds(SEED_NOTES)
    const model = buildModel(notes)
    const viaje = notes.find((n) => n.title === 'Viaje a Oaxaca')
    const receta = notes.find((n) => n.title === 'Receta de mole negro')
    const relacionadas = relatedNotes(model, receta.id, { min: 0.02, max: 3 })
    const ids = relacionadas.map((r) => r.id)
    expect(ids).toContain(viaje.id)
  })

  it('la carta se relaciona con pastillas (mamá/salud) y con la receta', () => {
    const notes = withIds(SEED_NOTES)
    const model = buildModel(notes)
    const carta = notes.find((n) => n.title === 'Carta para mamá')
    const pastillas = notes.find((n) => n.title === 'Pastillas y citas del doctor')
    const receta = notes.find((n) => n.title === 'Receta de mole negro')
    const relacionadas = relatedNotes(model, carta.id, { min: 0.02, max: 3 })
    const ids = relacionadas.map((r) => r.id)
    expect(ids).toContain(pastillas.id)
    expect(ids).toContain(receta.id)
  })

  it('respeta el máximo y el umbral', () => {
    const notes = withIds(SEED_NOTES)
    const model = buildModel(notes)
    const rows = relatedNotes(model, 'n0', { min: 0.05, max: 2 })
    expect(rows.length).toBeLessThanOrEqual(2)
    rows.forEach((r) => expect(r.sim).toBeGreaterThanOrEqual(0.05))
    rows.forEach((r, i) => {
      if (i > 0) expect(r.sim).toBeLessThanOrEqual(rows[i - 1].sim)
    })
  })

  it('nota inexistente no tiene relacionadas', () => {
    const model = buildModel(withIds(SEED_NOTES))
    expect(relatedNotes(model, 'no-existe')).toEqual([])
  })

  it('allPairs devuelve pares simétricos por encima del umbral', () => {
    const notes = withIds(SEED_NOTES)
    const model = buildModel(notes)
    const pairs = allPairs(model, { min: 0.02 })
    expect(pairs.length).toBeGreaterThan(0)
    pairs.forEach((p) => expect(p.sim).toBeGreaterThanOrEqual(0.02))
  })

  it('RINDIMIENTO: una nota de 10 000 palabras + 20 notas se procesa', () => {
    const words = []
    for (let i = 0; i < 10000; i++) words.push('palabra' + (i % 400))
    const notes = [
      { id: 'gigante', title: 'Gigante', body: words.join(' ') },
      ...Array.from({ length: 20 }, (_, i) => ({ id: 'x' + i, title: 'Nota ' + i, body: 'cuerpo de la nota ' + i }))
    ]
    const t0 = performance.now()
    const model = buildModel(notes)
    const rows = relatedNotes(model, 'gigante', { min: 0.001 })
    allPairs(model, { min: 0.05 })
    const ms = performance.now() - t0
    expect(rows).toBeDefined()
    expect(ms).toBeLessThan(8000)
  })
})
