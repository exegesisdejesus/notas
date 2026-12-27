// Estructura estática de la aplicación (barra superior, barra lateral,
// área del editor con panel derecho, vistas de grafo y estadísticas).

export const LAYOUT_HTML = `
  <header class="topbar">
    <div class="brand" title="Notas">
      <svg class="brand-icon" viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="6" width="52" height="52" rx="12" fill="currentColor" opacity="0.92"/><line x1="18" y1="20" x2="46" y2="20" stroke="#fff7ed" stroke-width="4" stroke-linecap="round"/><line x1="18" y1="32" x2="42" y2="32" stroke="#fff7ed" stroke-width="4" stroke-linecap="round"/><line x1="18" y1="44" x2="36" y2="44" stroke="#fde6c8" stroke-width="4" stroke-linecap="round"/></svg>
      <img class="brand-logo hidden" data-logo alt="">
      <span class="brand-name">Notas</span>
    </div>
    <div class="searchwrap">
      <input id="q" type="search" placeholder="Buscar en tus notas… (Ctrl+K)" autocomplete="off" aria-label="Buscar en tus notas">
    </div>
    <nav class="views" aria-label="Vistas">
      <button data-view="notes" class="view-btn active">Editor</button>
      <button data-view="graph" class="view-btn">Grafo</button>
      <button data-view="stats" class="view-btn">Estadísticas</button>
    </nav>
    <div class="actions">
      <button id="btn-new" class="btn primary" aria-label="Nueva nota">+ Nueva</button>
      <button id="btn-theme" class="btn icon" aria-label="Cambiar tema" title="Cambiar tema (claro/oscuro/automático)">◐</button>
      <button id="btn-settings" class="btn icon" aria-label="Ajustes" title="Ajustes (Ctrl+,)">⚙</button>
    </div>
  </header>
  <div class="layout">
    <aside class="sidebar" id="sidebar"></aside>
    <main class="main">
      <div id="view-notes" class="view">
        <div class="notewrap">
          <div class="notebar">
            <input id="note-title" class="title-input" placeholder="Título de la nota" maxlength="300" aria-label="Título de la nota">
            <div class="notebar-actions">
              <button id="btn-preview" class="btn" title="Alternar vista previa">👁 Vista</button>
              <button id="btn-tts" class="btn" title="Leer en voz alta">▶ Escuchar</button>
              <button id="btn-translate" class="btn" title="Traducir la nota (panel temporal)">🌐 Traducir</button>
              <div class="export-wrap">
                <button id="btn-export" class="btn" aria-haspopup="true" title="Exportar la nota">Exportar ▾</button>
                <div class="export-menu hidden" id="export-menu">
                  <button data-export="html">HTML (plantilla)</button>
                  <button data-export="pdf">PDF (imprimir)</button>
                  <button data-export="md">Markdown (.md)</button>
                  <div class="export-menu-sep" role="separator"></div>
                  <label class="export-keep-dark" for="export-keep-dark">
                    <input type="checkbox" id="export-keep-dark">
                    <span>Mantener modo oscuro</span>
                  </label>
                  <p class="export-keep-hint">Fondo carbón y grises jerarquizados en HTML y PDF</p>
                </div>
              </div>
            </div>
          </div>
          <div class="savebar">
            <span id="save-state" class="save-state"></span>
            <div class="reading-strip" id="reading-strip" hidden></div>
            <span id="stats-bar" class="stats-bar"></span>
          </div>
          <div class="editor-area">
            <div id="editor-host" class="editor-host"></div>
            <div id="preview" class="preview markdown-body hidden"></div>
            <div id="empty-state" class="empty-state">
              <p class="empty-big">No hay ninguna nota abierta</p>
              <p>Elige una de la lista o crea una nueva con <strong>+ Nueva</strong>.</p>
            </div>
          </div>
          <aside class="rail" id="rail"></aside>
        </div>
      </div>
      <div id="view-graph" class="view hidden"></div>
      <div id="view-stats" class="view hidden"></div>
    </main>
  </div>
`
