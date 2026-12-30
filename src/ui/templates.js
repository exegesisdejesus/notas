// Plantillas de nota disponibles al crear una nota nueva (§ "plantillas"
// del plan) + diálogo de creación.

export const TEMPLATES = [
  {
    id: 'vacio',
    name: 'Nota vacía',
    icon: '📄',
    description: 'Empieza desde cero',
    tags: [],
    body: ''
  },
  {
    id: 'viaje',
    name: 'Diario de viaje',
    icon: '🧭',
    description: 'Itinerario, mochila y pendientes',
    tags: ['viaje'],
    body: '# Título del viaje\n\n## Itinerario\n- Día 1: \n- Día 2: \n\n## Qué llevar en la mochila\n- \n\n## Pendientes\n- [ ] \n'
  },
  {
    id: 'receta',
    name: 'Receta',
    icon: '🍲',
    description: 'Ingredientes y preparación paso a paso',
    tags: ['receta'],
    body: '# Nombre de la receta\n\nFuente: \n\n## Ingredientes\n- \n\n## Preparación\n1. \n2. \n\n## Notas\n- \n'
  },
  {
    id: 'carta',
    name: 'Carta',
    icon: '✉️',
    description: 'Escribe a alguien querido',
    tags: ['carta'],
    body: '# Carta para …\n\nQuerido/a …:\n\n\n\nCon cariño,\n'
  },
  {
    id: 'salud',
    name: 'Salud y medicamentos',
    icon: '💊',
    description: 'Horarios, dosis y citas médicas',
    tags: ['salud'],
    body: '# Horario de medicamentos\n\n## Medicamentos\n| Medicina | Dosis | Horario |\n| --- | --- | --- |\n|  |  |  |\n\n## Citas\n- \n\n## Pendientes\n- [ ] \n'
  },
  {
    id: 'reunion',
    name: 'Reunión',
    icon: '🗓️',
    description: 'Agenda, acuerdos y tareas',
    tags: ['reunión'],
    body: '# Reunión: tema\n\nFecha: \n\n## Agenda\n1. \n\n## Acuerdos\n- \n\n## Tareas\n- [ ] (responsable, fecha)\n'
  }
]

export function templateById(id) {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0]
}

/** Modal para crear una nota a partir de una plantilla. */
export function openNewNoteDialog(onCreate) {
  document.querySelector('.newnote-overlay')?.remove()
  const overlay = document.createElement('div')
  overlay.className = 'overlay newnote-overlay'
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-label="Nueva nota">
      <header class="modal-head"><h2>Nueva nota</h2><button class="btn icon" data-close title="Cerrar">✕</button></header>
      <div class="modal-body">
        <div class="tpl-grid">
          ${TEMPLATES.map(
            (t) => `
          <button class="tpl-card" data-tpl="${t.id}">
            <span class="tpl-icon">${t.icon}</span>
            <span class="tpl-name">${t.name}</span>
            <span class="tpl-desc">${t.description}</span>
          </button>`
          ).join('')}
        </div>
      </div>
    </div>`
  document.body.appendChild(overlay)
  const close = () => {
    document.removeEventListener('keydown', onKey)
    overlay.remove()
  }
  const onKey = (e) => {
    if (e.key === 'Escape') close()
  }
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.closest('[data-close]')) {
      close()
      return
    }
    const card = e.target.closest('[data-tpl]')
    if (!card) return
    const tpl = templateById(card.dataset.tpl)
    close()
    onCreate?.(tpl)
  })
  document.addEventListener('keydown', onKey)
}
