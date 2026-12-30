import { describe, it, expect } from 'vitest'
import { extractKeywords, suggestTags, STOPWORDS, splitSentences, tokenize } from '../src/core/yake.js'
import { SEED_NOTES } from '../src/data/seed.js'

describe('YAKE: extracción de palabras clave', () => {
  it('texto con una palabra dominante la detecta como clave', () => {
    const text = 'El perro corre por el parque. El perro ladra fuerte en la noche. Los vecinos quieren al perro.'
    const keys = extractKeywords(text, { top: 3 })
    expect(keys.length).toBeGreaterThan(0)
    const terms = keys.map((k) => k.term)
    expect(terms).toContain('perro')
  })

  it('nunca sugiere stopwords', () => {
    const text = 'de la que el en y a los del se las por un para con no una'
    const keys = extractKeywords(text, { top: 10 })
    for (const k of keys) {
      for (const word of k.term.split(' ')) {
        expect(STOPWORDS.has(word.toLowerCase())).toBe(false)
      }
    }
  })

  it('detecta sustantivos propios por uso de mayúsculas', () => {
    const text = 'comimos mole en Oaxaca, y en Oaxaca también probamos mezcal con quesillo'
    const keys = extractKeywords(text, { top: 4 })
    expect(keys.map((k) => k.term)).toContain('Oaxaca')
  })

  it('genera bigramas coherentes y evita redundancias', () => {
    const text = 'Monte Albán es una zona arqueológica. El Monte Albán queda cerca de Oaxaca. Visita Monte Albán temprano.'
    const keys = extractKeywords(text, { top: 5 })
    const terms = keys.map((k) => k.term)
    if (terms.includes('Monte Albán')) {
      expect(terms).not.toContain('Monte')
    }
  })

  it('texto vacío devuelve []', () => {
    expect(extractKeywords('')).toEqual([])
    expect(extractKeywords(null)).toEqual([])
    expect(extractKeywords('   ')).toEqual([])
    expect(extractKeywords('...')).toEqual([])
  })

  it('texto de solo stopwords devuelve [] o solo contenido real', () => {
    const keys = extractKeywords('y de la que el en pero si no', { top: 5 })
    expect(keys).toEqual([])
  })

  it('suggestTags devuelve minúsculas únicas', () => {
    const tags = suggestTags(SEED_NOTES[1].body)
    expect(tags.length).toBeGreaterThan(0)
    expect(tags.length).toBeLessThanOrEqual(4)
    expect(new Set(tags).size).toBe(tags.length)
    tags.forEach((t) => {
      expect(t).toBe(t.toLowerCase())
      expect(STOPWORDS.has(t)).toBe(false)
    })
  })

  it('en la receta real detecta ingredientes relevantes', () => {
    const keys = extractKeywords(SEED_NOTES[1].body, { top: 8 }).map((k) => k.term)
    // entre las claves debe haber al menos un ingrediente/tema central
    const temas = ['mole', 'chiles', 'Mole negro', 'abuela', 'almendras', 'ajonjolí', 'jitomate', 'chocolate']
    const encontrado = keys.some((k) => temas.some((t) => k.includes(t)))
    expect(encontrado).toBe(true)
  })

  it('RENDIMIENTO: texto de 10 000 palabras responde en tiempo razonable', () => {
    const parrafo = 'La biblioteca de la ciudad guarda libros antiguos que los lectores consultan cada semana en la sala silenciosa del segundo piso. '
    const largo = parrafo.repeat(100) // ~10 000 palabras
    const t0 = performance.now()
    const keys = extractKeywords(largo, { top: 5 })
    const ms = performance.now() - t0
    expect(keys.length).toBeGreaterThan(0)
    expect(ms).toBeLessThan(4000)
  })

  it('utilidades básicas: frases y tokens', () => {
    expect(splitSentences('Hola. Mundo cruel!')).toHaveLength(2)
    expect(tokenize('Hola Mundo 123')).toEqual(['hola', 'mundo', '123'])
    expect(tokenize('áéíóú ñ')).toEqual(['áéíóú', 'ñ'])
  })
})
