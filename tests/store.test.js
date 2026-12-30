import { describe, it, expect, beforeEach } from 'vitest'
import { NoteStore, MemoryStorage, ensureSeeded, wordCount } from '../src/core/store.js'
import { SEED_NOTES } from '../src/data/seed.js'

describe('NoteStore', () => {
  let storage
  let store

  beforeEach(() => {
    storage = new MemoryStorage()
    store = new NoteStore(storage)
  })

  it('crea notas con id único y campos completos', async () => {
    const a = await store.create({ title: 'A', body: 'hola' })
    const b = await store.create({ title: 'B', body: 'mundo' })
    expect(a.id).toBeTruthy()
    expect(b.id).not.toBe(a.id)
    expect(a.title).toBe('A')
    expect(a.version).toBe(1)
    expect(a.tags).toEqual([])
  })

  it('lista las notas más recientes primero', async () => {
    await store.create({ title: 'Vieja', body: 'x' })
    await store.create({ title: 'Nueva', body: 'y' })
    const list = store.list()
    expect(list[0].title).toBe('Nueva')
    expect(list.length).toBe(2)
  })

  it('actualiza y persiste entre instancias con el mismo storage', async () => {
    const n = await store.create({ title: 'T', body: 'original' })
    await store.update(n.id, { body: 'cambiado', tags: ['viaje', 'viaje'] })
    const segunda = new NoteStore(storage)
    const nota = segunda.get(n.id)
    expect(nota.body).toBe('cambiado')
    expect(nota.tags).toEqual(['viaje']) // sin duplicados
    expect(nota.version).toBe(2)
  })

  it('elimina notas y devuelve true/false', async () => {
    const n = await store.create({ title: 'X' })
    expect(await store.remove(n.id)).toBe(true)
    expect(await store.remove('inexistente')).toBe(false)
    expect(store.get(n.id)).toBeNull()
    expect(store.count()).toBe(0)
  })

  it('resiste datos corruptos en localStorage (JSON roto, campos inválidos)', () => {
    storage.setItem('notas.data.v1', '{json roto')
    const s = new NoteStore(storage)
    expect(s.count()).toBe(0)

    storage.setItem('notas.data.v1', JSON.stringify([{ id: 'ok', body: 'hola' }, { sin: 'id' }, null, 42]))
    const s2 = new NoteStore(storage)
    expect(s2.count()).toBe(1)
    expect(s2.get('ok').title).toBe('Nota sin título')
  })

  it('CONDICIÓN DE CARRERA: 50 actualizaciones simultáneas no pierden ninguna', async () => {
    const n = await store.create({ title: 'Contador', body: '0' })
    const updates = []
    for (let i = 1; i <= 50; i++) {
      updates.push(store.update(n.id, { body: `valor ${i}` }))
    }
    await Promise.all(updates)
    const final = store.get(n.id)
    expect(final.version).toBe(51) // 1 inicial + 50 actualizaciones
    expect(final.body).toBe('valor 50') // el último en la cola gana de forma consistente
    // el JSON persistido nunca queda a medias
    expect(() => JSON.parse(storage.getItem('notas.data.v1'))).not.toThrow()
    const arr = JSON.parse(storage.getItem('notas.data.v1'))
    expect(arr).toHaveLength(1)
  })

  it('CONDICIÓN DE CARRERA: crear y borrar la misma nota en paralelo no rompe el estado', async () => {
    const n = await store.create({ title: 'Efímera' })
    await Promise.all([store.remove(n.id), store.update(n.id, { body: 'cambio tardío' })])
    const recargado = new NoteStore(storage)
    expect(recargado.count()).toBe(0)
  })

  it('exporta e importa (round-trip)', async () => {
    await store.create({ title: 'Una', body: 'x', tags: ['a'] })
    await store.create({ title: 'Dos', body: 'y' })
    const json = store.exportAll()
    const otro = new NoteStore(new MemoryStorage())
    const count = await otro.importAll(json)
    expect(count).toBe(2)
    expect(otro.count()).toBe(2)
    expect(otro.list().map((x) => x.title)).toContain('Una')
  })

  it('importAll rechaza basura con un error claro', async () => {
    await expect(store.importAll('no soy json')).rejects.toThrow('JSON')
    await expect(store.importAll('{"algo": 1}')).rejects.toThrow('Formato')
    await expect(store.importAll({ notes: [{ sin: 'nada' }] })).resolves.toBe(0)
  })

  it('import con ids duplicados regenera el id y no sobreescribe', async () => {
    const existente = await store.create({ title: 'Original', body: 'x' })
    const data = { notes: [{ id: existente.id, title: 'Importada', body: 'y' }] }
    const count = await store.importAll(JSON.stringify(data))
    expect(count).toBe(1)
    expect(store.count()).toBe(2)
    expect(store.get(existente.id).title).toBe('Original')
  })

  it('ensureSeeded solo crea las notas la primera vez', async () => {
    expect(await ensureSeeded(store, SEED_NOTES)).toBe(true)
    expect(store.count()).toBe(SEED_NOTES.length)
    expect(await ensureSeeded(store, SEED_NOTES)).toBe(false)
    expect(store.count()).toBe(SEED_NOTES.length)
  })

  it('wordCount cuenta palabras unicode', () => {
    expect(wordCount('hola mundo áéíóú')).toBe(3)
    expect(wordCount('')).toBe(0)
    expect(wordCount(null)).toBe(0)
  })
})
