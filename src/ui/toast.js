// Avisos flotantes (toasts) no bloqueantes.

let container = null

export function toast(message, kind = 'info', ms = 2800) {
  if (typeof document === 'undefined') return
  if (!container) {
    container = document.createElement('div')
    container.className = 'toasts'
    document.body.appendChild(container)
  }
  const el = document.createElement('div')
  el.className = `toast toast-${kind}`
  el.textContent = message
  container.appendChild(el)
  setTimeout(() => {
    el.classList.add('out')
    setTimeout(() => el.remove(), 300)
  }, ms)
}
