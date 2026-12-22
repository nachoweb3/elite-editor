# Elite Editor

![Elite Editor](docs/brand/elite-editor.svg)

![Demo de Elite Editor](docs/demo.gif)

**Un editor de vídeo local y gratuito con timeline real y un asistente IA cuyas decisiones puedes revisar.**

## Estudio automático para Windows

La beta reúne el montaje automático, la unión de grabaciones por partes y la revisión manual en la misma línea de tiempo. [Descarga el ZIP de Windows](https://github.com/nachoweb3/elite-editor/releases/tag/v0.3.0-beta.5) o [compila desde el código del estudio](studio/README.md). El estudio guarda los proyectos en tu equipo y usa una cuenta local.

<p align="center"><a href="docs/demo-text-edit.mp4"><img src="docs/demo-text-edit.gif" alt="Demo de edición por texto: importar un clip, quitar dos frases de la transcripción y exportar el MP4 (73 s)" width="100%"></a></p>
<p align="center"><sub>▶ Demo de edición por texto (73 s, con sonido): importa un clip, quita dos frases de la transcripción con Whisper local y exporta el MP4. <a href="docs/demo-text-edit.mp4">Abrir el MP4</a>.</sub></p>

El editor basado en OpenCut que se describe a continuación funciona de forma independiente y se puede usar sin cuenta. La generación externa opcional utiliza tu clave y los créditos de tu proveedor.

## Instalar en un paso (Windows)

Descarga el ZIP del repositorio (o usa `git clone`) y abre **INSTALL_ELITE_EDITOR.cmd** con doble clic. Comprueba **Node.js 24+**, **Bun 1.2.18** y **FFmpeg + ffprobe**, descarga lo que falte en `runtime\tools` (sin permisos de administrador), instala las dependencias, prepara las carpetas locales y abre **http://127.0.0.1:5181/projects**. No necesitas Git si descargas el ZIP. No cierres la ventana mientras editas.

Para Elite Editor Studio, abre **INSTALL_STUDIO.cmd** con doble clic. Comprueba Node.js 24+ y FFmpeg + ffprobe, instala lo que falte, compila la interfaz y abre **http://127.0.0.1:5173**. `ELITE_EDITOR.cmd` e `INICIAR_ESTUDIO.cmd` hacen las mismas comprobaciones antes de abrir la aplicación. La preparación no descarga modelos ni incluye tus claves o grabaciones.

<details>
<summary>Instalación manual desde el código</summary>

```powershell
git clone https://github.com/nachoweb3/elite-editor.git
cd elite-editor
npm ci
npm exec --yes --package=bun@1.2.18 -- bun install --cwd vendor/opencut-classic --frozen-lockfile
npm run setup
npm run dev
```

Abre http://127.0.0.1:5181/projects. Después puedes usar `ELITE_EDITOR.cmd`.

</details>

## Qué incluye

- Timeline de OpenCut adaptada: medios, capas, textos, recortes y keyframes.
- Zoom animado con rombos, selección de zona del lienzo y posición X/Y, más **movimientos automáticos en un clic** (acercamiento/alejamiento lento, paneos y *punch-in* en el cabezal). Veinte estilos de texto editables organizados por uso.
- Asistente integrado: propuesta de cortes, subtítulos editables e instrucciones con revisión antes/después.
- **Edición por texto:** lee la transcripción, escucha cada frase, quítala o recupérala, busca en ella y descarga los subtítulos en SRT, VTT o texto sin renderizar.
- **Quitar muletillas y repeticiones** («eh», «mmm», «que que», «vamos a vamos a») con vista previa de cuántas son y cuántos segundos ahorras.
- **Instrucciones sin Ollama:** un intérprete local en español e inglés entiende cortes exactos («quita del 1:05 al 1:30», «los últimos 10 segundos») y ajustes («sube un poco el contraste», «blanco y negro», «subtítulos arriba», «quita las ojeras»). Con Ollama, los cortes explícitos siguen usando reglas exactas y, si el modelo propone un plan inválido, las reglas lo sustituyen.
- **Trabajos con progreso real y botón Cancelar:** porcentaje en vivo de análisis, transcripción y render; cancelar detiene FFmpeg/Python al instante.
- **Estado del motor** en el asistente: qué funciona en tu equipo (FFmpeg, transcripción, IA local, retoque, NVENC) y cómo arreglar lo que falta. `npm run doctor` muestra lo mismo en la terminal.
- **Mapa del montaje y estadísticas:** franja del original con lo que queda (clic para escuchar), duración antes/después, palabras por minuto, porcentaje de voz y pausa más larga.
- **Edición palabra a palabra y corrección de texto:** abre una frase, marca palabras sueltas y quítalas; corrige errores de transcripción en línea o con buscar y reemplazar (con opción de recordarlo para futuras transcripciones).
- **Ritmo:** acorta automáticamente las pausas largas dejando un respiro natural.
- **Exportar y publicar:** aprueba la propuesta, elige formato (YouTube, Reels, TikTok, Shorts, 4K), haz el render final y descarga MP4/SRT/ASS; crea una miniatura con el fotograma y texto que elijas; genera títulos, descripción, hashtags y capítulos de YouTube listos para copiar (reglas locales o IA local).
- **Subtítulos para vídeo corto:** al llevarlos a la timeline elige de 1 a 5 palabras por subtítulo.
- **Interfaz Xeno:** diseño propio de cristal y neón con esquinas HUD, auroras, cabezal luminoso y botones de energía. Usa fuentes del sistema (sin descargas) y respeta «reducir movimiento».
- Análisis local opcional con Whisper, FFmpeg y Ollama; retoque facial con MediaPipe y voz limpia.
- Limpieza manual de vídeo/voz y 14 controles de belleza, incluidos tamaños de ojos, nariz y boca en ambos sentidos. Procesamiento previo sobre una copia, con cuatro presets de partida.
- Diez efectos GPU, incluido chroma key; nueve animaciones de entrada/salida (con «Ambas» y curva suave) que parten de la posición real del clip, y 188 audios CC0 preinstalados.
- Audio con categorías, búsqueda por autor/colección, orden por duración y favoritos locales.
- Explicaciones stickman que puedes revisar, quitar y componer en el render.
- Biblioteca con tu identidad de proyecto, universo animado y firma @nacho_web3.

## Primera edición

Lee la [guía introductoria completa](docs/GETTING_STARTED.es.md), también disponible en **Guía de primeros pasos** dentro de Mis proyectos.

Crea un proyecto y carga tu vídeo en Medios. Para editar manualmente, trabaja en la timeline. Para recibir ayuda, vincula la grabación en Asistente IA, analiza y revisa antes de añadir los cortes. Las instrucciones siguen el flujo **Mejorar instrucción → Ver qué cambiaría → Aplicar a la propuesta IA**. La propuesta y la timeline son estados diferentes: aplicar una instrucción no sustituye tus capas manuales.

**Idioma de la interfaz:** español por defecto y opción en inglés. La primera visita sigue el idioma del navegador (`es*` → español; si no, inglés). El botón 🌐 de la cabecera cambia entre **Español** y **English** en cualquier momento y la elección se guarda en `localStorage` (`elite-lang`). La capa inglesa cubre la portada, proyectos, la interfaz del editor y el espacio de trabajo principal del Studio; algunos paneles avanzados y textos heredados pueden seguir en español.

Los modelos se instalan aparte. La [guía principal](README.md#optional-local-ai) explica cómo preparar Python, Whisper, Ollama y el modelo facial. La edición manual no necesita claves de IA. Sin Python el render sigue funcionando: el retoque facial se omite con un aviso.

### Ajustes avanzados

En `config/studio.json`:

- `promptEngine`: `"auto"` (por defecto: reglas exactas para cortes explícitos, Ollama para lo demás y reglas si Ollama falla), `"ollama"` o `"rules"` (nunca llama al modelo).
- `fillers`: muletillas adicionales que quieras detectar, por ejemplo `["o sea", "en plan", "vale"]`. Por defecto solo se detectan sonidos de duda que nunca son contenido.

Variables de entorno: `ELITE_OLLAMA_URL` (por defecto `http://127.0.0.1:11434`) y `ELITE_OLLAMA_MODEL` para usar otro modelo de Ollama.

## Límites claros

Esta alfa todavía no ofrece una sincronización completa entre todas las capas de OpenCut y el motor FFmpeg. Stickman y movimientos de cámara del motor aparecen en el vídeo procesado; no se convierten todavía en capas/keyframes nativos. Las entradas/salidas no son disoluciones entre clips solapados. Chroma key no equivale a segmentación automática de personas.

Los proyectos de timeline se guardan en el navegador y los originales del asistente en disco. No borres los datos del sitio sin copia de tu trabajo. Falta ampliar las pruebas de exportación en navegador con grabaciones largas y material real. El servidor actual es local, no una plataforma SaaS multiusuario.

## Participa

Queremos que la edición local gratuita sea útil por sí misma. Los servicios remotos son una posible extensión futura; **no hay sistema de pagos**. Puedes ayudarnos con una estrella, errores reproducibles, traducciones y contribuciones pequeñas que incluyan pruebas. Consulta la [hoja de ruta](docs/ROADMAP.md), [arquitectura](docs/ARCHITECTURE.md) y [licencias y atribuciones](THIRD_PARTY_NOTICES.md).

**Created totally free by @nacho_web3. Innovation is our flag.**
