import { describe, it, expect } from 'vitest'
import { translate } from '../src/core/translator.js'

describe('Traductor ligero ES<->EN', () => {
  it('traduce palabras comunes', () => {
    expect(translate('hola', 'es-en')).toBe('hello')
    expect(translate('gracias', 'es-en')).toBe('thank you')
    expect(translate('mundo', 'es-en')).toBe('world')
    expect(translate('pastillas', 'es-en')).toBe('pills')
    expect(translate('la cocina de la abuela', 'es-en')).toContain('grandma')
  })

  it('conserva la capitalización', () => {
    expect(translate('Hola', 'es-en')).toBe('Hello')
    expect(translate('Oaxaca', 'es-en')).toBe('Oaxaca')
  })

  it('frases hechas se traducen como unidad', () => {
    expect(translate('por favor', 'es-en')).toBe('please')
    expect(translate('Te quiero mucho', 'es-en')).toBe('I love you very much')
    expect(translate('buenos días', 'es-en')).toBe('good morning')
    expect(translate('presión arterial', 'es-en')).toBe('blood pressure')
  })

  it('palabras desconocidas se conservan tal cual', () => {
    expect(translate('los xyzzy plumajes', 'es-en')).toContain('xyzzy')
    expect(translate('asdfgh', 'es-en')).toBe('asdfgh')
  })

  it('la puntuación y los números se conservan', () => {
    expect(translate('850 mg', 'es-en')).toBe('850 mg')
    expect(translate('hola!', 'es-en')).toBe('hello!')
  })

  it('elimina ¿ y ¡ al pasar a inglés', () => {
    expect(translate('¿cómo estás?', 'es-en')).not.toContain('¿')
  })

  it('no rompe los enlaces wiki ni los encabezados markdown', () => {
    const out = translate('# Receta de mole\n\nve a [[Viaje a Oaxaca]]', 'es-en')
    expect(out).toContain('#')
    expect(out).toContain('[[Viaje a Oaxaca]]')
  })

  it('traduce de vuelta EN->ES', () => {
    expect(translate('hello', 'en-es')).toBe('hola')
    expect(translate('thank you very much', 'en-es')).toContain('gracias')
    expect(translate('good morning', 'en-es')).toBe('buenos días')
    expect(translate('blood pressure', 'en-es')).toBe('presión arterial')
    expect(translate('I love you', 'en-es')).toBe('Te quiero')
    expect(translate('i love you', 'en-es')).toBe('te quiero')
  })

  it('round-trip básico', () => {
    const en = translate('hola mundo', 'es-en')
    expect(translate(en, 'en-es')).toBe('hola mundo')
  })

  it('texto vacío devuelve vacío', () => {
    expect(translate('', 'es-en')).toBe('')
    expect(translate(null, 'es-en')).toBe('')
  })

  it('una nota semilla real se traduce con contenido reconocible', () => {
    const out = translate('El mole negro oaxaqueño lleva chiles, almendras, ajonjolí y chocolate.', 'es-en')
    expect(out).toContain('mole')
    expect(out).toContain('chilies')
    expect(out).toContain('almonds')
    expect(out).toContain('sesame')
    expect(out).toContain('chocolate')
  })
})
