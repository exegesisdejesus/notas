// Grafo de conocimiento:
// - Modo conceptos (spec §6.4): nodos = keyphrases (YAKE), aristas =
//   co-ocurrencia en la misma nota; Louvain los agrupa en comunidades.
// - Modo notas: nodos = notas, aristas = enlaces [[wiki]] + similitud TF-IDF.

import Graph from 'graphology'
import louvain from 'graphology-communities-louvain'
import { buildModel, allPairs, normalizeText } from './tfidf.js'
import { extractKeywords } from './yake.js'
import { extractWikiLinks } from './sanitize.js'
import { wordCount } from './store.js'

export const PALETTE = [
  '#c2410c', '#0f766e', '#7c3aed', '#b45309', '#1d4ed8',
  '#be185d', '#4d7c0f', '#9333ea', '#0891b2', '#a16207'
]

/** Paleta de 12 colores para el grafo de conceptos (§6.4). */
export const PALETTE12 = [
  '#c2410c', '#0f766e', '#7c3aed', '#b45309', '#1d4ed8', '#be185d',
  '#4d7c0f', '#9333ea', '#0891b2', '#a16207', '#dc2626', '#0d9488'
]

/**
 * Construye el grafo de las notas.
 * - Aristas "wiki": enlaces [[Título]] resueltos entre notas existentes.
 * - Aristas "sim": pares con similitud TF-IDF >= minSim.
 * Cada nodo recibe: label, size, x/y (tras applyLayout), color y community.
 */
export function buildGraph(notes, { minSim = 0.05 } = {}) {
  const g = new Graph({ type: 'undirected' })
  for (const n of notes) {
    const words = wordCount(n.body)
    g.addNode(n.id, {
      label: n.title || 'Nota sin título',
      words,
      size: 3.5 + Math.min(8, Math.log2(1 + words) * 1.8),
      x: 0.5,
      y: 0.5,
      color: PALETTE[0],
      community: 0,
      noteId: n.id
    })
  }

  const addEdge = (source, target, attrs) => {
    if (source === target || !g.hasNode(source) || !g.hasNode(target)) return
    if (g.hasEdge(source, target)) return
    g.addEdge(source, target, attrs)
  }

  // Enlaces manuales [[wiki]]
  const byTitle = new Map(notes.map((n) => [normalizeText(n.title), n.id]))
  for (const n of notes) {
    for (const title of extractWikiLinks(n.body)) {
      const target = byTitle.get(normalizeText(title))
      if (target) addEdge(n.id, target, { kind: 'wiki', weight: 1.2, size: 2.2, color: '#92400e' })
    }
  }

  // Similitud TF-IDF
  const model = buildModel(notes)
  for (const { source, target, sim } of allPairs(model, { min: minSim })) {
    addEdge(source, target, { kind: 'sim', weight: sim, size: 1 + sim * 6, color: '#94a3b8' })
  }

  // Comunidades (Louvain). Grafo vacío o sin aristas no rompe nada.
  if (g.order > 0) {
    try {
      const communities = louvain(g)
      if (communities && typeof communities === 'object') {
        for (const [node, c] of Object.entries(communities)) {
          g.setNodeAttribute(node, 'community', c)
        }
      }
    } catch {
      /* cada nodo conserva su comunidad 0 */
    }
    // nodos aislados: cada uno en su propia comunidad (se ven separados en la leyenda)
    let maxCommunity = 0
    g.forEachNode((_n, a) => { if (a.community > maxCommunity) maxCommunity = a.community })
    g.forEachNode((node, a) => {
      if (g.degree(node) === 0) {
        maxCommunity += 1
        a.community = maxCommunity
      }
    })
  }
  g.forEachNode((node, attrs) => {
    attrs.color = PALETTE[Math.abs(attrs.community) % PALETTE.length]
  })
  return g
}

/** Layout determinista: cada comunidad se agrupa en un arco de círculo. */
export function applyLayout(g) {
  const groups = new Map()
  g.forEachNode((node, attrs) => {
    const c = attrs.community || 0
    if (!groups.has(c)) groups.set(c, [])
    groups.get(c).push(node)
  })
  const comms = [...groups.keys()]
  const R = 0.30
  g.forEachNode((node, attrs) => {
    const c = attrs.community || 0
    const ci = comms.indexOf(c)
    const members = groups.get(c)
    const mi = members.indexOf(node)
    const ang = (ci / comms.length) * 2 * Math.PI + 0.5
    const cx = 0.5 + R * Math.cos(ang)
    const cy = 0.5 + R * Math.sin(ang)
    const clamp = (v) => Math.min(0.86, Math.max(0.14, v))
    if (members.length > 1) {
      const inner = (mi / members.length) * 2 * Math.PI + (ci * 1.3)
      const r = Math.min(0.13, 0.045 + members.length * 0.025)
      attrs.x = clamp(cx + r * Math.cos(inner))
      attrs.y = clamp(cy + r * Math.sin(inner))
    } else {
      attrs.x = clamp(cx)
      attrs.y = clamp(cy)
    }
  })
}

/** Resumen de comunidades para la leyenda. */
export function communitySummary(g) {
  const groups = new Map()
  g.forEachNode((node, attrs) => {
    const c = attrs.community || 0
    if (!groups.has(c)) groups.set(c, { community: c, count: 0, sample: [], color: attrs.color, degrees: 0 })
    const grp = groups.get(c)
    grp.count += 1
    grp.degrees += g.degree(node)
    if (grp.sample.length < 3) grp.sample.push(attrs.label)
  })
  return [...groups.values()].sort((a, b) => b.count - a.count)
}

/** Grado (número de conexiones) por nodo, para estadísticas. */
export function degreesByNote(g) {
  const out = new Map()
  g.forEachNode((node, attrs) => out.set(node, { degree: g.degree(node), label: attrs.label }))
  return out
}

/* ============ grafo de conceptos / keyphrases (spec §6.4) ============ */

/** Keyphrases (YAKE) de una nota, sobre título + cuerpo. */
export function keyphrasesOf(note, { perNote = 6 } = {}) {
  return extractKeywords(`${note.title || ''}\n${note.body || ''}`, { top: perNote })
}

/**
 * Grafo de conceptos: nodos = keyphrases de todas las notas; dos conceptos
 * se conectan si co-ocurren en la misma nota (weight = nº de notas compartidas).
 * Si hay más de `maxNodes`, se conservan los de mayor grado (spec: 2000 → 500).
 * Tamaño de nodo = grado, entre 5 y 40 px.
 */
export function buildKeyphraseGraph(notes, { perNote = 6, maxNodes = 500 } = {}) {
  const index = new Map() // clave normalizada -> {label, noteIds}
  for (const n of notes) {
    for (const k of keyphrasesOf(n, { perNote })) {
      const key = normalizeText(k.term)
      if (!key) continue
      let entry = index.get(key)
      if (!entry) {
        entry = { label: k.term, noteIds: new Set() }
        index.set(key, entry)
      }
      entry.noteIds.add(n.id)
    }
  }

  const g = new Graph({ type: 'undirected' })
  for (const [key, entry] of index) {
    g.addNode(key, {
      label: entry.label,
      term: entry.label,
      noteIds: [...entry.noteIds],
      size: 5,
      color: PALETTE12[0],
      community: 0,
      x: 0.5,
      y: 0.5
    })
  }

  const bump = (a, b) => {
    if (a === b || !g.hasNode(a) || !g.hasNode(b)) return
    if (g.hasEdge(a, b)) g.setEdgeAttribute(a, b, 'weight', g.getEdgeAttribute(a, b, 'weight') + 1)
    else g.addEdge(a, b, { weight: 1, size: 1, color: '#a8a29e' })
  }
  for (const n of notes) {
    const keys = keyphrasesOf(n, { perNote })
      .map((k) => normalizeText(k.term))
      .filter((k) => g.hasNode(k))
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) bump(keys[i], keys[j])
    }
  }

  if (g.order > maxNodes) {
    const keep = new Set(
      [...g.nodes()].sort((a, b) => g.degree(b) - g.degree(a)).slice(0, maxNodes)
    )
    for (const node of [...g.nodes()]) {
      if (!keep.has(node)) g.dropNode(node)
    }
  }

  if (g.order > 0) {
    try {
      const communities = louvain(g)
      if (communities && typeof communities === 'object') {
        for (const [node, c] of Object.entries(communities)) {
          g.setNodeAttribute(node, 'community', c)
        }
      }
    } catch { /* sin comunidades: todos en 0 */ }
  }

  let maxDeg = 0
  g.forEachNode((node) => {
    const deg = g.degree(node)
    if (deg > maxDeg) maxDeg = deg
  })
  g.forEachNode((node, a) => {
    a.degree = g.degree(node)
    a.size = maxDeg ? 5 + (a.degree / maxDeg) * 35 : 5
    a.color = PALETTE12[Math.abs(a.community || 0) % PALETTE12.length]
  })

  applyLayout(g)
  return g
}

/** Concepto representativo de cada comunidad (el de mayor grado). */
export function communityLabels(g) {
  const best = new Map()
  g.forEachNode((node, a) => {
    const c = a.community || 0
    const cur = best.get(c)
    if (!cur || g.degree(node) > cur.degree) {
      best.set(c, { label: a.label, degree: g.degree(node), color: a.color, community: c })
    }
  })
  return best
}

/** Leyenda del grafo de conceptos: comunidad + representante + tamaño. */
export function conceptLegend(g) {
  const labels = communityLabels(g)
  const groups = new Map()
  g.forEachNode((_node, a) => {
    const c = a.community || 0
    if (!groups.has(c)) groups.set(c, { community: c, count: 0, color: a.color, label: labels.get(c)?.label || '' })
    groups.get(c).count += 1
  })
  return [...groups.values()].sort((a, b) => b.count - a.count)
}

/**
 * Categoría de cada nota (§5 paso 4): la comunidad del keyphrase con mayor
 * puntaje de la nota, etiquetada con el concepto representativo de esa comunidad.
 */
export function noteCategoriesFromGraph(g, notes, { perNote = 6 } = {}) {
  const labels = communityLabels(g)
  const out = new Map()
  for (const n of notes) {
    const top = keyphrasesOf(n, { perNote })
      .map((k) => normalizeText(k.term))
      .find((key) => g.hasNode(key))
    if (!top) {
      out.set(n.id, { category: null, color: null, keyphrase: null })
      continue
    }
    const comm = g.getNodeAttribute(top, 'community') || 0
    const rep = labels.get(comm)
    out.set(n.id, {
      category: rep?.label ?? `Tema ${comm + 1}`,
      color: rep?.color ?? null,
      keyphrase: g.getNodeAttribute(top, 'label')
    })
  }
  return out
}

/** Atajo: grafo de conceptos + categorías en un solo paso. */
export function noteCategories(notes, opts = {}) {
  const g = buildKeyphraseGraph(notes, opts)
  return { graph: g, categories: noteCategoriesFromGraph(g, notes, opts) }
}
