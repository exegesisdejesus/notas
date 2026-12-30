import { describe, it, expect } from 'vitest'
import { titleFromBody } from '../src/core/store.js'

describe('titleFromBody (título automático desde la primera línea)', () => {
  it('toma la primera línea con texto como título', () => {
    expect(titleFromBody('\n\nHola mundo\nsegunda línea')).toBe('Hola mundo')
    expect(titleFromBody('Mi gran idea')).toBe('Mi gran idea')
  })

  it('quita encabezados, listas y citas markdown', () => {
    expect(titleFromBody('## Mi gran idea')).toBe('Mi gran idea')
    expect(titleFromBody('# Solo un título')).toBe('Solo un título')
    expect(titleFromBody('- punto de lista')).toBe('punto de lista')
    expect(titleFromBody('> una cita')).toBe('una cita')
    expect(titleFromBody('1. paso uno')).toBe('paso uno')
  })

  it('quita énfasis y resuelve enlaces wiki y markdown', () => {
    expect(titleFromBody('**negrita** y _cursiva_')).toBe('negrita y cursiva')
    expect(titleFromBody('`codigo`')).toBe('codigo')
    expect(titleFromBody('[[destino|alias]]')).toBe('alias')
    expect(titleFromBody('[[destino]]')).toBe('destino')
    expect(titleFromBody('[texto](https://ejemplo.com)')).toBe('texto')
  })

  it('colapsa espacios y limita la longitud a 120', () => {
    expect(titleFromBody('   a    b   ')).toBe('a b')
    expect(titleFromBody('x'.repeat(500)).length).toBe(120)
  })

  it('devuelve cadena vacía si el cuerpo no tiene texto', () => {
    expect(titleFromBody('')).toBe('')
    expect(titleFromBody('\n \n\t')).toBe('')
  })
})
