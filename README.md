# Rumbo

Prototipo didáctico para explorar carreras y conversar en familia. El flujo tiene cuatro momentos: **Descubre** (swipe sin cifras), **Arma tu ruta** (3 ejes), **Cierra 3 caminos** y **Reporte**.

## Stack

- Vite 8 + React 19 + TypeScript
- CSS propio (sin Framer Motion/Zustand/router)
- Hash routing (`#/`, `#/swipe`, `#/mano`, `#/catalogo`, `#/reporte`)
- Persistencia local versionada en `localStorage` (`rumbo.partida.v2`) con costura de repositorio

## Ejecutar

```bash
npm install
cp .env.example .env   # opcional; sin .env la Carta IA usa el modo mock
npm run dev
npm run api            # API en http://localhost:3001 (lee .env)
```

En `.env` se configura el proveedor de la Carta IA (`RUMBO_IA_MODE`, `RUMBO_IA_PROVIDER`, `RUMBO_IA_API_KEY`, `RUMBO_IA_MODEL`), el puerto de la API (`RUMBO_API_PORT`) y la URL del cliente (`VITE_RUMBO_API_URL`). Si falta configuración, el juego sigue funcionando con la plantilla local. `.env` está en `.gitignore`; el archivo de ejemplo es `.env.example`.

### Probar la Carta IA con Google ADK

La Carta IA corre como agente de **Google ADK** dentro de la API, con el modelo de Gemini y una herramienta que lee el CSV del catálogo (`src/data/manantial-carreras.csv`). El agente conoce la mano, las rondas y las tres rutas finales, pero no puntúa ni decide por el estudiante.

1. En `.env`: `RUMBO_IA_MODE=live`, `RUMBO_IA_PROVIDER=adk`, `RUMBO_IA_API_KEY` (llave de [Google AI Studio](https://aistudio.google.com/apikey)) y `RUMBO_IA_MODEL` (por ejemplo `gemini-3.5-flash-lite`).
2. Reinicia `npm run api`: el `.env` se lee **solo al arrancar**, no hay recarga en caliente. El log debe decir `IA=adk · <modelo>`.
3. Con la API corriendo, `npm run ia:check` verifica el agente y prueba consejo, chat de partida, evaluación de presiones y chat del informe; avisa si alguna respuesta sigue saliendo de la plantilla local.

También se puede usar otro proveedor compatible con `chat/completions` con `RUMBO_IA_PROVIDER=openai` y `RUMBO_IA_API_URL` (OpenAI, OpenRouter, Groq, etc.). Sin `.env` o si el proveedor falla, todo cae a la plantilla determinista.

La llave vive solo en el servidor: nunca la pongas en variables `VITE_*`, que terminan en el navegador.

## Despliegue

La API sirve también el build de Vite, así que Rumbo es un solo servicio: `docker build -t rumbo .` y la llave como variable de entorno. Hay blueprint de Render (`render.yaml`) y el paso a paso en `docs/DESPLIEGUE.md`.

## Verificación

```bash
npm run build
npm run lint
node scripts/verify-engine.ts
```

## Datos provisionales

- `src/data/manantial-carreras.csv`: 40 carreras (se conserva el nombre de archivo del respaldo).
- `src/data/manantial-perfiles.csv`: perfiles P01–P10.
- `src/careers-index.json`: cruza nombre/id con SVG, área y color.

Los CSV son respaldo provisional copiado desde `Manantial-Track2`. Al recibir CSV oficiales, reemplazar los archivos en `src/data/` manteniendo el contrato de columnas y volver a ejecutar la verificación.

## Flujo

1. **Inicio**: elegir perfil demo o crear perfil propio (mapeo determinista de intereses).
2. **Descubre**: conservar hasta 5 cartas por lo que atraen, sin ver puntajes ni cifras.
3. **Arma tu ruta**: asignar una carta distinta a cada eje:
   - **Vocación**: ¿qué te llama?
   - **Viabilidad**: ¿lo puedes sostener? Incluye una micro-pregunta opcional por carta.
   - **Contexto**: ¿funciona para tu vida?
4. **Cierra 3 caminos**: se requiere al menos un camino viable (oferta pública o pensión dentro del presupuesto). La diversidad de área/tipo es una sugerencia no bloqueante.
5. **Reporte**: puntaje `/12`, desglose, eje de cada camino, lectura de presiones y autonomía, chat con la IA sobre el informe, transparencia y compartir por WhatsApp/copiar.

## Comodines

- **Rescate / Explorar**: es la única forma de abrir el catálogo durante la partida. Tiene 2 usos; cada cambio consume 1. Navegar el catálogo es libre.
- **Comodín IA**: tarjeta visible que da pistas indirectas (sin cifras, sin instituciones, sin recomendar una carrera concreta). Tiene 3 usos, uno por eje. Hoy usa plantillas deterministas con validador; queda la costura para un proveedor real.

## Reglas clave

- Durante el juego no se muestra el puntaje `/12` ni rankings: solo señales cualitativas.
- Puntaje `/12` determinista: intereses 4 + académico 3 + presupuesto 3 + preferencia 2. Se muestra completo solo en el reporte.
- Nunca se muestra "gratis". Etiqueta pública literal: `Opción pública disponible · Requiere examen de admisión`.
- Las partidas de versiones anteriores (`manantial.partida.v1`) se invalidan con un aviso y se empieza una nueva.
- Responsive: 360×780, 768, 1024 y 1280+. En escritorio se usa panel lateral + grilla de cartas, no el móvil estirado.

## Costuras para integración futura

- Backend: `src/lib/api/types.ts` (`RumboApi`).
- IA/LLM: `src/lib/ai/companion.ts` (`CompanionProvider`). El plan es conectar Google ADK en TypeScript detrás de esa interfaz.
- Persistencia: `src/lib/api/repository.ts` (`LocalStorageGameRepository`, `MemoryGameRepository`).

## Documentación

- Plan de rediseño: `.ultron/plans/2026-11-30-rumbo-redesign.md`
- Decisiones: `docs/DECISIONES.md`
