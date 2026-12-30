// Panel de estadísticas: totales, etiquetas más usadas, notas más
// conectadas y actividad reciente. Todo calculado desde el almacén.

import { wordCount } from '../core/store.js'
import { buildGraph, degreesByNote } from '../core/graph.js'
import { escapeHtml } from '../core/sanitize.js'

function readingTime(words) {
  const minutes = words / 200
  if (minutes < 1) return '< 1 min'
  return `${Math.round(minutes)} min`
}

export function renderStats(root, notes) {
  const g = buildGraph(notes, { minSim: 0.05 })
  const degrees = degreesByNote(g)
  const totalWords = notes.reduce((acc, n) => acc + wordCount(n.body), 0)
  const tagCounts = new Map()
  for (const n of notes) {
    for (const tag of n.tags) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1)
  }
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  const maxTag = topTags[0]?.[1] || 1

  const connected = notes
    .map((n) => ({ n, degree: degrees.get(n.id)?.degree ?? 0 }))
    .sort((a, b) => b.degree - a.degree)
    .slice(0, 6)

  // actividad de los últimos 14 días
  const days = []
  const now = new Date()
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    days.push({
      key: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }),
      count: 0
    })
  }
  for (const n of notes) {
    const key = new Date(n.updatedAt).toISOString().slice(0, 10)
    const day = days.find((x) => x.key === key)
    if (day) day.count += 1
  }
  const maxDay = Math.max(1, ...days.map((x) => x.count))

  root.innerHTML = `
    <div class="statsview">
      <div class="stat-cards">
        <div class="stat-card"><span class="stat-num">${notes.length}</span><span class="stat-label">Notas</span></div>
        <div class="stat-card"><span class="stat-num">${totalWords.toLocaleString('es-MX')}</span><span class="stat-label">Palabras</span></div>
        <div class="stat-card"><span class="stat-num">${tagCounts.size}</span><span class="stat-label">Etiquetas</span></div>
        <div class="stat-card"><span class="stat-num">${g.size}</span><span class="stat-label">Enlaces</span></div>
        <div class="stat-card"><span class="stat-num">${readingTime(totalWords)}</span><span class="stat-label">Lectura total</span></div>
      </div>
      <div class="stats-grid">
        <section class="stat-panel">
          <h3>Etiquetas más usadas</h3>
          ${
            topTags.length
              ? topTags
                  .map(
                    ([tag, count]) => `
            <div class="bar-row">
              <span class="bar-label">${escapeHtml(tag)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.round((count / maxTag) * 100)}%"></div></div>
              <span class="bar-value">${count}</span>
            </div>`
                  )
                  .join('')
              : '<p class="muted">Sin etiquetas aún.</p>'
          }
        </section>
        <section class="stat-panel">
          <h3>Notas más conectadas</h3>
          ${
            connected.length
              ? connected
                  .map(
                    ({ n, degree }) => `
            <div class="conn-row">
              <span class="conn-title">${escapeHtml(n.title)}</span>
              <span class="conn-degree">${degree} ${degree === 1 ? 'conexión' : 'conexiones'}</span>
            </div>`
                  )
                  .join('')
              : '<p class="muted">Sin notas aún.</p>'
          }
        </section>
        <section class="stat-panel">
          <h3>Actividad (14 días)</h3>
          <div class="activity">
            ${days
              .map(
                (d) => `
              <div class="day-col" title="${d.label}: ${d.count}">
                <div class="day-bar" style="height:${Math.round((d.count / maxDay) * 56) + 4}px"></div>
                <span class="day-count">${d.count || ''}</span>
              </div>`
              )
              .join('')}
          </div>
        </section>
      </div>
    </div>
  `
}
