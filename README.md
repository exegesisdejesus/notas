# Notas 📝

App de notas **local-first** (todo vive en tu navegador, sin servidor ni cuenta) con funciones que realmente ayudan a organizar lo que escribes: etiquetas automáticas, notas que se enlazan solas, un grafo de conocimiento y más.

Construida con **Vite + JavaScript vanilla** (sin frameworks) según la especificación del proyecto.

## Características

| # | Función | Cómo funciona |
|---|---------|---------------|
| 1 | **Editor Markdown** | CodeMirror 6 con numeración, historial, búsqueda y reemplazo (Ctrl+F), tema claro/oscuro y autocompletado de `[[enlaces]]` |
| 2 | **Autoguardado** | Guarda mientras escribes (debounce 400 ms) en `localStorage`; escrituras encoladas a prueba de carreras |
| 3 | **Etiquetas automáticas** | Extracción de palabras clave estilo **YAKE** (Campos et al. 2018) con sugerencias en un clic |
| 4 | **Notas relacionadas** | Similitud **TF-IDF + coseno** con el título ponderado ×3; enlaces `[[wiki]]` manuales con alias |
| 5 | **Grafo de conocimiento** | **graphology + Sigma.js**, detección de comunidades **Louvain**, colores por tema, arrastre de nodos y umbral de sensibilidad ajustable |
| 6 | **Búsqueda** | **FlexSearch** full-text, insensible a mayúsculas/acentos, con fragmentos y resaltado `<mark>` |
| 7 | **Estadísticas** | Totales, palabras, etiquetas más usadas, notas más conectadas y actividad de 14 días |
| 8 | **Lectura en voz alta** | TTS con la API `SpeechSynthesis`: voz y velocidad configurables, pausa/reanudar y lectura por frases |
| 9 | **Exportar** | Nota → **HTML independiente** descargable y **PDF** (diálogo de imprimir); respaldo/importación JSON de todas las notas. Opción **«Mantener modo oscuro»**: HTML y PDF salen con fondo carbón muy oscuro y texto gris carbón jerarquizado — el mismo tono, solo cambia la intensidad: h1 el más intenso bajando hasta h6, y el párrafo conserva el mismo gris en todo el texto |
| 10 | **Plantillas** | Vacía, diario de viaje, receta, carta, salud/medicamentos y reunión |
| 11 | **Traducción ES⇄EN** | Traductor ligero integrado (ver nota abajo) |
| 12 | **Ajustes** | Tema claro/oscuro/automático, tamaño de letra, voz TTS, velocidad, respaldo y borrado seguro |
| — | **Seguridad** | Todo el Markdown pasa por `marked` + **DOMPurify**; los fragmentos de búsqueda se escapan antes de resaltarse |

Se cargan 4 notas de ejemplo (viaje, receta, carta, pastillas) para que el grafo, las relaciones y las etiquetas se vean desde el primer arranque. Bórralas cuando quieras.

## Mantener modo oscuro al exportar 🌑

En el menú **Exportar ▾** hay una casilla **«Mantener modo oscuro»** (también en Ajustes → Exportar). Al activarla, el HTML descargado y el PDF salen con el tema **Carbón**:

- **Fondo carbón muy oscuro** (#101214) en toda la página, también en el PDF impreso.
- **Texto gris carbón jerarquizado**: todos los niveles usan el MISMO tono frío de gris, cambiando solo la intensidad — h1 el más intenso, bajando hasta h6.
- **El párrafo conserva el mismo gris** (#9aa2ad) durante todo el texto, de principio a fin.
- Para el PDF se usa `print-color-adjust: exact`, pero si tu navegador no pinta el fondo, activa **«Gráficos de fondo»** en el diálogo de imprimir.

La casilla se recuerda entre sesiones, y la plantilla **Carbón** también puede elegirse a mano como plantilla fija para HTML o PDF en Ajustes → Exportar.

## Ejecutar

```bash
npm install
npm run dev        # desarrollo (http://localhost:5173)
npm test           # suite de tests (Vitest)
npm run build      # build de producción en dist/
npm run preview    # sirve el build
```

Requiere Node 18+.

## Tests

Suite con **Vitest** (entorno jsdom), incluidos los casos adversos de la especificación:

- notas vacías a través de todo el pipeline
- notas de 10 000 palabras con acotación de tiempo
- condiciones de carrera: 50 actualizaciones simultáneas, crear/borrar en paralelo, dos "pestañas"
- inyección XSS (`<script>`, `onerror`, `javascript:`, iframes, SVG con `onload`)
- caracteres unicode hostiles (emoji, CJK, árabe, egipcio antiguo)

```bash
npm test
```

## Estructura

```
src/
├── main.js            # arranque
├── styles.css         # sistema de diseño (claro/oscuro)
├── core/              # lógica pura (testeable sin navegador)
│   ├── store.js       #   almacen + cola anti-carreras + respaldo
│   ├── yake.js        #   palabras clave (YAKE simplificado)
│   ├── tfidf.js       #   vectores, coseno, notas relacionadas
│   ├── graph.js       #   grafo + Louvain + layout por comunidades
│   ├── search.js      #   índice FlexSearch + snippets resaltados
│   ├── sanitize.js    #   marked + DOMPurify + enlaces [[wiki]]
│   └── translator.js  #   traductor ES⇄EN ligero
├── ui/                # vistas (navegador)
│   ├── app.js         #   controlador principal
│   ├── editor.js      #   CodeMirror 6
│   ├── graphView.js   #   Sigma.js
│   ├── statsView.js   #   estadísticas
│   ├── settingsView.js#   modal de ajustes
│   ├── templates.js   #   plantillas de nota
│   ├── tts.js         #   lectura en voz alta
│   ├── export.js      #   HTML / PDF / respaldo
│   └── toast.js       #   avisos
├── data/seed.js       # notas de ejemplo
└── lib/dictionary.js  # diccionario ES⇄EN
tests/                 # Vitest (store, yake, tfidf, search, sanitize, translator, graph, extremos)
```

## Nota sobre la traducción

La especificación proponía el modelo neuronal **M2M100** (~300 MB en ONNX) para traducir entre español e inglés. En un entorno sin conexión y sin descarga de modelos, ese tamaño no es viable, así que esta entrega incluye un **traductor ligero integrado** (diccionario + frases + morfología de plural, ~350 entradas) que funciona siempre, sin conexión y sin peso. Crea una **copia traducida** de la nota (no destruye el original). Para traducciones largas o profesionales conviene revisar el resultado.

Para retomar la idea del modelo local, quedaría añadir [transformers.js](https://huggingface.co/docs/transformers.js) con un modelo de traducción cuantizado y cargarlo bajo demanda — la interfaz ya está aislada en `src/core/translator.js`.

## Privacidad

Tus notas nunca salen del navegador: se guardan en `localStorage` y el procesamiento (YAKE, TF-IDF, grafo, traducción, TTS) es 100 % local. Exporta un respaldo desde **Ajustes → Datos** de vez en cuando.

## Licencia

MIT
