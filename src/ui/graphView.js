// Vista del grafo de conocimiento con Sigma.js (§6.4), dos modos:
// - Conceptos (spec): nodos = keyphrases (YAKE), aristas = co-ocurrencia,
//   color = comunidad Louvain (12 colores), tamaño = grado (5-40 px).
//   Clic en nodo → filtra las notas que contienen ese concepto.
//   Clic en arista → muestra las notas donde ambos conceptos co-ocurren.
// - Notas: nodos = notas, aristas = [[wiki]] + similitud TF-IDF.
// Tooltip al pasar el cursor; zoom, pan y arrastre de nodos.

import Sigma from 'sigma'
import { escapeHtml } from '../core/sanitize.js'
import {
  buildGraph, applyLayout, communitySummary,
  buildKeyphraseGraph, conceptLegend
} from '../core/graph.js'

function esc(s) {
  return escapeHtml(String(s))
}

export function createGraphView(root, {
  getNotes,
  minSim = 0.15,
  onOpenNote,
  onMinSimChange,
  onFilterByConcept
}) {
  root.innerHTML = `
    <div class="graphview">
      <div class="graph-toolbar">
        <div class="graph-modes" role="tablist" aria-label="Modo del grafo">
          <button class="btn graph-mode active" data-mode="concepts" title="Nodos = conceptos clave; aristas = co-ocurrencia">Conceptos</button>
          <button class="btn graph-mode" data-mode="notes" title="Nodos = notas; aristas = enlaces y similitud">Notas</button>
        </div>
        <label class="graph-slider" data-slider-wrap>
          <span>Sensibilidad de enlaces</span>
          <input data-threshold type="range" min="0.02" max="0.30" step="0.01" value="${minSim}">
          <output data-threshold-out>${minSim.toFixed(2)}</output>
        </label>
        <p class="graph-hint" data-hint></p>
      </div>
      <div class="graph-mount" data-mount></div>
      <div class="graph-legend" data-legend></div>
    </div>
  `

  const mount = root.querySelector('[data-mount]')
  const legend = root.querySelector('[data-legend]')
  const slider = root.querySelector('[data-threshold]')
  const sliderOut = root.querySelector('[data-threshold-out]')
  const sliderWrap = root.querySelector('[data-slider-wrap]')
  const hint = root.querySelector('[data-hint]')
  const modesBar = root.querySelector('.graph-modes')

  let sigma = null
  let threshold = minSim
  let mode = 'concepts'
  let edgePanel = null

  function currentHint() {
    return mode === 'concepts'
      ? 'Cada nodo es un concepto clave de tus notas. Dos conceptos se unen si aparecen en la misma nota; los colores son temas detectados automáticamente (Louvain). Clic en un nodo filtra sus notas; clic en una arista muestra dónde co-ocurren.'
      : 'Cada nodo es una nota. Las aristas gruesas son enlaces [[wiki]]; las grises, similitud TF-IDF. Los colores indican comunidades. Clic en un nodo abre la nota.'
  }

  function setMode(next) {
    mode = next
    modesBar.querySelectorAll('.graph-mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === next))
    sliderWrap.classList.toggle('hidden', next !== 'notes')
    hint.textContent = currentHint()
    refresh()
  }

  modesBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.graph-mode')
    if (btn) setMode(btn.dataset.mode)
  })

  slider.addEventListener('input', () => {
    threshold = Number(slider.value)
    sliderOut.textContent = threshold.toFixed(2)
    onMinSimChange?.(threshold)
    refresh()
  })

  function showTooltip(text, x, y) {
    let tip = mount.querySelector('.graph-tooltip')
    if (!tip) {
      tip = document.createElement('div')
      tip.className = 'graph-tooltip'
      mount.appendChild(tip)
    }
    tip.innerHTML = text
    tip.style.left = `${x + 14}px`
    tip.style.top = `${y + 12}px`
    tip.classList.add('visible')
  }

  function hideTooltip() {
    mount.querySelector('.graph-tooltip')?.classList.remove('visible')
  }

  function showEdgeNotes(labelA, labelB, noteIds, notesById) {
    edgePanel?.remove()
    edgePanel = document.createElement('div')
    edgePanel.className = 'edge-panel'
    const rows = noteIds
      .map((id) => notesById.get(id))
      .filter(Boolean)
      .map((n) => `<button class="edge-note" data-open="${n.id}">${esc(n.title)}</button>`)
      .join('')
    edgePanel.innerHTML = `
      <header>
        <strong>“${esc(labelA)}” + “${esc(labelB)}”</strong>
        <button class="btn icon" data-close title="Cerrar">✕</button>
      </header>
      <p class="muted small">Co-ocurren en ${noteIds.length} ${noteIds.length === 1 ? 'nota' : 'notas'}:</p>
      <div>${rows}</div>
    `
    root.querySelector('.graphview').appendChild(edgePanel)
    edgePanel.querySelector('[data-close]').addEventListener('click', () => edgePanel.remove())
    edgePanel.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open]')
      if (btn) {
        edgePanel.remove()
        onOpenNote?.(btn.dataset.open)
      }
    })
  }

  function refresh() {
    if (sigma) {
      try {
        sigma.kill()
      } catch { /* ya muerto */ }
      sigma = null
    }
    edgePanel?.remove()
    edgePanel = null
    hideTooltip()

    const notes = getNotes()
    const notesById = new Map(notes.map((n) => [n.id, n]))
    legend.innerHTML = ''

    let g
    if (mode === 'concepts') {
      g = buildKeyphraseGraph(notes)
    } else {
      g = buildGraph(notes, { minSim: threshold })
      applyLayout(g)
    }

    if (g.order === 0) {
      mount.innerHTML = '<div class="graph-empty">Aún no hay notas que graficar.</div>'
      return
    }
    if (mount.clientWidth === 0 || mount.clientHeight === 0) {
      mount.innerHTML = ''
      return
    }
    mount.innerHTML = ''

    sigma = new Sigma(g, mount, {
      renderLabels: true,
      labelRenderedSizeThreshold: 4,
      labelFont: 'sans-serif',
      labelSize: 12,
      labelWeight: '600',
      labelColor: { color: '#8a7d6b' },
      labelGridCellSize: 100,
      minCameraRatio: 0.3,
      maxCameraRatio: 8,
      zIndexing: { enabled: true }
    })
    try {
      sigma.getCamera().setState({ ratio: 1.4 })
    } catch { /* cámara no disponible */ }

    // ---- interacciones ----
    let dragged = null
    let mouse = { x: 0, y: 0 }
    sigma.on('downNode', ({ node }) => {
      dragged = node
      sigma.getGraph().setNodeAttribute(node, 'highlighted', true)
    })
    sigma.on('mousemoveBody', (e) => {
      mouse = { x: e.x, y: e.y }
      if (dragged && sigma) {
        try {
          const pos = sigma.viewportToGraph(e)
          sigma.getGraph().setNodeAttribute(dragged, 'x', pos.x)
          sigma.getGraph().setNodeAttribute(dragged, 'y', pos.y)
          sigma.refresh()
        } catch { /* fuera de lienzo */ }
      }
    })
    const release = () => {
      if (dragged && sigma) {
        try {
          sigma.getGraph().removeNodeAttribute(dragged, 'highlighted')
        } catch { /* nodo ya eliminado */ }
        sigma.refresh()
      }
      dragged = null
    }
    sigma.on('mouseup', release)
    sigma.on('mouseupOutside', release)

    sigma.on('enterNode', ({ node }) => {
      const a = g.getNodeAttributes(node)
      const degree = g.degree(node)
      const extra =
        mode === 'concepts'
          ? `<br><span>${degree} ${degree === 1 ? 'conexión' : 'conexiones'} · ${a.noteIds?.length || 0} ${a.noteIds?.length === 1 ? 'nota' : 'notas'}</span>`
          : `<br><span>${degree} ${degree === 1 ? 'conexión' : 'conexiones'} · ${a.words || 0} palabras</span>`
      showTooltip(`<strong>${esc(a.label)}</strong>${extra}`, mouse.x, mouse.y)
    })
    sigma.on('leaveNode', hideTooltip)

    sigma.on('clickNode', ({ node }) => {
      const a = g.getNodeAttributes(node)
      if (mode === 'concepts') {
        onFilterByConcept?.(a.noteIds || [], a.label)
      } else {
        onOpenNote?.(node)
      }
    })

    sigma.on('clickEdge', ({ edge }) => {
      if (mode !== 'concepts') return
      try {
        const [a, b] = g.extremities(edge)
        const na = g.getNodeAttributes(a)
        const nb = g.getNodeAttributes(b)
        const shared = na.noteIds.filter((id) => nb.noteIds.includes(id))
        showEdgeNotes(na.label, nb.label, shared, notesById)
      } catch { /* arista desaparecida */ }
    })

    // ---- leyenda ----
    if (mode === 'concepts') {
      legend.innerHTML =
        conceptLegend(g)
          .map(
            (c) => `
        <div class="legend-item">
          <span class="legend-dot" style="background:${c.color}"></span>
          <span class="legend-text">
            <strong>${esc(c.label || 'Tema')}</strong>
            <span class="legend-sample">${c.count} ${c.count === 1 ? 'concepto' : 'conceptos'}</span>
          </span>
        </div>`
          )
          .join('') +
        `<div class="legend-item legend-meta">${g.order} conceptos · ${g.size} co-ocurrencias</div>`
    } else {
      const summary = communitySummary(g)
      const isolated = summary.filter((s) => s.count === 1).length
      legend.innerHTML =
        summary
          .map(
            (s) => `
        <div class="legend-item">
          <span class="legend-dot" style="background:${s.color}"></span>
          <span class="legend-text">
            <strong>${s.count} ${s.count === 1 ? 'nota' : 'notas'}</strong>
            <span class="legend-sample">${s.sample.map((t) => esc(t)).join(' · ')}</span>
          </span>
        </div>`
          )
          .join('') +
        `<div class="legend-item legend-meta">${g.order} nodos · ${g.size} enlaces · ${isolated} ${isolated === 1 ? 'nota aislada' : 'notas aisladas'}</div>`
    }
  }

  hint.textContent = currentHint()
  sliderWrap.classList.add('hidden')
  refresh()

  return { refresh }
}
