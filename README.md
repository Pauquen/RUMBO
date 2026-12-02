# Rumbo

App web de orientación vocacional con dinámica de cartas y tres rondas
(vocación, viabilidad y contexto). Cliente React 19 + Vite, API Node 24 y una
Carta IA opcional con Google ADK.

Guía para instalar, ejecutar y desplegar **Rumbo** en local. Para decisiones de
arquitectura revisa `docs/DECISIONES.md`; para el contrato HTTP, `docs/API.md`;
para el agente de IA, `docs/ADK.md`.

---

## 1. Inicio rápido

Requisito principal: **Node.js 24 o superior**. No hay base de datos.

```bash
# Desde la raíz del repo
npm ci
cp .env.example .env     # opcional: sin .env todo funciona en modo mock

# Terminal 1: API + agente de la Carta IA
npm run api

# Terminal 2: cliente Vite
npm run dev
```

Abre **http://localhost:5173**.

- La API queda en **http://localhost:3001**.
- Vite hace proxy de `/api` hacia la API (`vite.config.ts`).
- Si no existe `.env`, la Carta IA usa plantillas locales: el juego funciona igual.

---

## 2. Requisitos

| Requisito | Versión | Para qué |
|---|---|---|
| Node.js | **24+** (verificado con `v24.22.2`) | Ejecuta TypeScript directamente (`node backend/api/servidor.ts`), usa `process.loadEnvFile` y corre los tests con `node --test` |
| npm | El incluido con Node | Instalar dependencias y ejecutar scripts |
| Docker | Opcional (CLI `29.6.1` disponible en este equipo) | Probar la imagen de producción |
| Llave de Google AI Studio | Opcional | Solo si quieres la Carta IA en modo `live` con Google ADK |
| Navegador moderno | — | Cliente React |

No se necesita PostgreSQL, Redis, autenticación ni un segundo servicio.
Las partidas viven **en memoria del proceso Node**.

> Ejecuta siempre los comandos desde la **raíz del repo**. El backend resuelve
> `.env`, `dist/`, `src/data/*.csv` y `src/careers-index.json` relativos al
> directorio de trabajo (`process.cwd()`).

---

## 3. Cómo está armado

### Desarrollo: dos procesos

```
Navegador ──► Vite :5173 ── proxy /api ──► Node API :3001
                  │                              │
                  │                              ├─ GameEngine (reglas, puntaje)
                  │                              ├─ Carta IA (mock o ADK)
                  │                              └─ CSV del catálogo
                  └─ React + CSS (estado solo en memoria/sessionStorage)
```

### Producción: un solo servicio

```
Navegador ──► Node :PORT
                 ├─ sirve dist/ (build de Vite)
                 └─ responde /api/* (incluido el agente ADK)
```

No hay CORS: el cliente y la API comparten origen. Por eso, en producción, el
mismo proceso sirve los estáticos y la API. El servidor es la única fuente de
verdad de la partida; el navegador solo envía comandos y guarda el `id` de la
partida en `sessionStorage`.

---

## 4. Puesta en marcha local, paso a paso

### 4.1 Instalar dependencias

```bash
git clone <url-del-repo>
cd rumbo
npm ci
```

Usa `npm install` solo si vas a modificar dependencias. `package-lock.json` está
versionado y es la referencia reproducible.

### 4.2 Configurar el entorno

```bash
cp .env.example .env
```

`.env` está en `.gitignore`: nunca se sube al repositorio. Sin `.env`, la API
arranca en modo `mock` y sin red.

Configuración mínima para una demo local (plantillas, sin costo):

```env
RUMBO_IA_MODE=mock
RUMBO_API_PORT=3001
VITE_RUMBO_API_URL=
```

### 4.3 Arrancar la API

```bash
npm run api
```

Salida esperada:

```text
API Rumbo escuchando en http://localhost:3001 (IA=mock · .env).
```

- `IA=mock` significa que la Carta IA usa plantillas deterministas.
- `· .env` indica que se cargó el archivo; si no existe, dirá `entorno del proceso`.
- Si ya existe `dist/index.html`, añade `· web=dist` y también sirve la web.
- `.env` se lee **solo al arrancar**. Después de editarlo, reinicia la API.

### 4.4 Arrancar el cliente

En otra terminal:

```bash
npm run dev
```

Vite imprime la URL local (por defecto **http://localhost:5173**). Rutas por hash:

- `#/` — inicio / perfiles
- `#/swipe` — Descubre
- `#/rumbo` — mesa de juego y reporte

El cliente necesita la API para jugar. Si la API no está corriendo, verás un
error de conexión al crear o reanudar una partida.

### 4.5 Comprobación rápida

Con la API corriendo:

```bash
# Catálogo: 40 carreras
curl -s localhost:3001/api/catalogo | head -c 200

# Perfiles P01–P10
curl -s localhost:3001/api/perfiles | head -c 200

# Crear una partida reproducible
curl -s -X POST localhost:3001/api/partidas \
  -H 'content-type: application/json' \
  -d '{"perfilId":"P09","semilla":"setup-check"}'
```

La partida debe nacer en fase `R1_AJUSTE` con 5 cartas en la mano.

---

## 5. Variables de entorno

Todas viven en `.env` (raíz del repo). Las variables ya presentes en el proceso
tienen prioridad sobre el archivo, así que puedes sobrescribir sin editarlo:

```bash
RUMBO_IA_MODE=mock npm run api
```

| Variable | Default | Ámbito | Uso |
|---|---|---|---|
| `RUMBO_IA_MODE` | `mock` | Servidor | `mock` = plantillas locales sin red. `live` = proveedor real |
| `RUMBO_IA_PROVIDER` | `adk` | Servidor | `adk` = Google ADK en el proceso. `openai` = endpoint compatible con OpenAI |
| `RUMBO_IA_API_KEY` | vacío | Servidor · secreto | Llave de Google AI Studio (o del proveedor OpenAI-compatible) |
| `RUMBO_IA_MODEL` | `gemini-2.5-flash` si falta | Servidor | Modelo a usar. El ejemplo del repo usa `gemini-3.5-flash-lite` |
| `RUMBO_IA_API_URL` | vacío | Servidor | Solo con `provider=openai`: URL base (`https://api.openai.com/v1`) o completa terminando en `/chat/completions` |
| `RUMBO_API_PORT` | `3001` | Servidor | Puerto local. Si no está, se usa `PORT`; si tampoco, `3001` |
| `PORT` | — | Servidor | Lo inyectan plataformas como Render, Fly o Docker. `RUMBO_API_PORT` tiene prioridad sobre `PORT` |
| `VITE_RUMBO_API_URL` | vacío | Cliente / build | URL pública de la API **sin barra final**. Vacío = mismo origen (proxy de Vite en dev; servicio único en prod) |

Reglas importantes:

- **Nunca pongas llaves en variables `VITE_*`**: terminan en el bundle del navegador.
- `VITE_RUMBO_API_URL` se incrusta en **tiempo de build**. Si la cambias, vuelve a compilar.
- En desarrollo déjala vacía: el proxy de Vite ya apunta a `localhost:3001`.
- El backend no tiene CORS. Para producción, sirve frontend y API desde el mismo origen
  (lo que ya hace el `Dockerfile`); no apuntes el navegador a otro origen sin un proxy delante.

---

## 6. Carta IA

La Carta IA **nunca puntúa ni decide** por el estudiante. Solo aconseja, responde
dudas y evalúa señales que el jugador confirma. Si el proveedor falla, expira
(12 s con ADK, 9 s con OpenAI; dos intentos) o responde fuera de contrato, la API
cae a la plantilla determinista: la partida nunca se bloquea.

### 6.1 Modo mock (recomendado para desarrollo)

```env
RUMBO_IA_MODE=mock
```

No usa red ni llave. Es el modo por defecto y suficiente para probar todo el flujo.

### 6.2 Modo live con Google ADK

1. Obtén una llave en [Google AI Studio](https://aistudio.google.com/apikey).
2. Edita `.env`:

   ```env
   RUMBO_IA_MODE=live
   RUMBO_IA_PROVIDER=adk
   RUMBO_IA_API_KEY=<tu-llave>
   RUMBO_IA_MODEL=gemini-3.5-flash-lite
   ```

3. Reinicia `npm run api`.
4. Verifica el log de arranque:

   ```text
   IA=adk · gemini-3.5-flash-lite · .env
   ```

   Si dice `live sin configuración completa → mock`, falta la llave (o, con
   `provider=openai`, la URL del proveedor).
5. Con la API corriendo, prueba las cuatro rutas de IA de punta a punta:

   ```bash
   npm run ia:check
   # o contra otro puerto:
   npm run ia:check -- http://localhost:4000
   ```

   El script compara contra la plantilla local: si la API sigue respondiendo con
   ella, avisa que reinicies `npm run api` (el `.env` no se recarga en caliente).

El agente lee el catálogo real desde `src/data/manantial-carreras.csv` mediante la
herramienta `consultar_catalogo`. No recibe nombre, colegio ni ciudad: solo el
contexto cerrado del motor.

### 6.3 Modo live con un proveedor compatible con OpenAI

Sirve para OpenAI, OpenRouter, Groq u otro endpoint con `chat/completions`:

```env
RUMBO_IA_MODE=live
RUMBO_IA_PROVIDER=openai
RUMBO_IA_API_URL=https://openrouter.ai/api/v1
RUMBO_IA_API_KEY=<tu-llave>
RUMBO_IA_MODEL=<modelo-del-proveedor>
```

Reinicia la API y ejecuta `npm run ia:check`.

### 6.4 Costos

Cada consejo, chat o evaluación en modo `live` es una llamada real al modelo.
Revisa la cuota de tu llave antes de una demo abierta. Para desarrollo y pruebas
automatizadas usa `mock`.

---

## 7. Scripts disponibles

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo Vite en `:5173` (requiere la API para jugar) |
| `npm run api` | API Node en `:3001`; sirve `dist/` si existe |
| `npm run build` | `tsc -b` + build de Vite → `dist/` |
| `npm run preview` | Sirve el build estático con Vite. Para probar producción usa mejor `npm run api` con `dist/` presente |
| `npm test` | Tests con `node --test` (motor, API, puntaje, simulador) |
| `npm run lint` | `oxlint` |
| `node scripts/verify-engine.ts` | Verificación del motor, datos, comodines, cierre y reporte |
| `npm run simulate` | Simulación de bots. Acepta `--n`, `--semilla`, `--bots`, `--perfiles`, `--metas` |
| `npm run ia:check` | Prueba el proveedor real de IA. Requiere `npm run api` corriendo |

Ejemplos del simulador:

```bash
npm run simulate -- --n 500 --semilla 20261201
npm run simulate -- --n 200 --bots voraz,optimo --perfiles P09,P10 --metas 60,90,125
```

También existen utilidades sueltas en `scripts/` (`diagnostico-estudiante.ts`,
`prueba-estudiante.mjs`, `prueba-ia.mjs`) que no están expuestas como scripts npm.

---

## 8. Verificación antes de una demo

Desde la raíz del repo:

```bash
npm run build
npm run lint
npm test
node scripts/verify-engine.ts
```

Resultado esperado en el estado actual del repo:

- `npm run build`: compila TypeScript y genera `dist/`.
- `npm run lint`: sin errores de oxlint.
- `npm test`: **36 pruebas**, todas en verde.
- `node scripts/verify-engine.ts`: **96 verificaciones**, 0 fallos.

Prueba manual mínima:

1. Abre `http://localhost:5173`.
2. Elige un perfil demo (por ejemplo P09) o crea uno propio.
3. Haz swipe y conserva hasta 5 cartas.
4. Juega las 3 rondas, usa un comodín y confirma una señal.
5. Llega al reporte y abre el chat del informe.

---

## 9. Build local en modo producción (sin Docker)

```bash
npm run build
npm run api
```

Abre **http://localhost:3001**: el mismo proceso sirve `dist/` y `/api/*`.
Si `dist/index.html` no existe, la API solo responde `/api/*` y no sirve la web.

Para usar otro puerto:

```bash
RUMBO_API_PORT=8080 npm run api
# http://localhost:8080
```

Recuerda:

- `VITE_RUMBO_API_URL` debe quedar vacía para el servicio único (mismo origen).
- Si la defines, se hornea en el build: vuelve a ejecutar `npm run build`.
- El servidor estático devuelve `index.html` para rutas desconocidas, así el
  routing por hash funciona al recargar.

---

## 10. Docker

La imagen es multi-stage: compila Vite con Node 24 y en runtime ejecuta
`node backend/api/servidor.ts` como usuario `node`. Incluye `dist/`, `backend/`,
`src/data/` y los CSV necesarios. `.env` queda fuera de la imagen.

### 10.1 Construir y probar en modo mock

```bash
docker build -t rumbo .
docker run --rm -p 8080:8080 -e RUMBO_IA_MODE=mock rumbo
```

Abre **http://localhost:8080**.

### 10.2 Probar con la IA en vivo

```bash
docker run --rm -p 8080:8080 \
  -e RUMBO_IA_MODE=live \
  -e RUMBO_IA_PROVIDER=adk \
  -e RUMBO_IA_MODEL=gemini-3.5-flash-lite \
  -e RUMBO_IA_API_KEY="$RUMBO_IA_API_KEY" \
  rumbo
```

Verifica:

```bash
curl -s localhost:8080/api/catalogo | head -c 200
```

### 10.3 Cuidado con `--env-file .env`

El `Dockerfile` define `PORT=8080`, pero `RUMBO_API_PORT` tiene prioridad sobre
`PORT`. Si haces `docker run --env-file .env` y tu `.env` local contiene
`RUMBO_API_PORT=3001`, el contenedor escuchará en **3001**, no en 8080.

Opciones correctas:

```bash
# A) Mapear el puerto que realmente usa el contenedor
docker run --rm -p 3001:3001 --env-file .env rumbo

# B) Usar un env file de despliegue sin RUMBO_API_PORT
docker run --rm -p 8080:8080 --env-file .env.deploy rumbo
```

Un `.env.deploy` para producción debería contener solo lo necesario:

```env
RUMBO_IA_MODE=live
RUMBO_IA_PROVIDER=adk
RUMBO_IA_MODEL=gemini-3.5-flash-lite
RUMBO_IA_API_KEY=<llave>
```

Nunca copies la llave dentro de la imagen ni la subas al repositorio.

---

## 11. Despliegue en Render (recomendado)

El repo incluye `render.yaml` como blueprint: un solo servicio Docker.

1. Sube el repo a GitHub. Si aún no hay remoto:

   ```bash
   git remote add origin git@github.com:<usuario>/rumbo.git
   git push -u origin main
   ```

2. En [render.com](https://render.com): **New → Blueprint** y selecciona el repo.
   Render lee `render.yaml` y crea el servicio `rumbo` con Docker.
3. En **Environment**, define `RUMBO_IA_API_KEY` con la llave de AI Studio.
   El blueprint ya trae:
   - `RUMBO_IA_MODE=live`
   - `RUMBO_IA_PROVIDER=adk`
   - `RUMBO_IA_MODEL=gemini-3.5-flash-lite`
4. Espera el deploy y verifica:
   - `https://<servicio>.onrender.com/` carga el juego.
   - El log dice `IA=adk · gemini-3.5-flash-lite · web=dist`.
   - `https://<servicio>.onrender.com/api/catalogo` responde JSON.

**Límites del plan gratuito:** el servicio duerme por inactividad. Al reiniciar
se pierden las partidas en curso porque viven en memoria; el cliente lo detecta
y reabre la mesa con la mano que salió del swipe, pero se pierde el avance.
El arranque en frío también afecta la primera petición.

---

## 12. Alternativas de despliegue

### Fly.io

```bash
fly launch --no-deploy      # detecta el Dockerfile
fly secrets set RUMBO_IA_MODE=live RUMBO_IA_PROVIDER=adk \
  RUMBO_IA_MODEL=gemini-3.5-flash-lite RUMBO_IA_API_KEY=<llave>
fly deploy
```

### Frontend y backend por separado

Rumbo está pensado como **un solo servicio**, pero se puede separar:

| Pieza | Qué desplegar | Configuración |
|---|---|---|
| Backend | La imagen del `Dockerfile` o `node backend/api/servidor.ts` con Node 24 | Variables `RUMBO_IA_*` y `PORT`. No definas `RUMBO_API_PORT` en producción |
| Frontend | La carpeta `dist/` generada con `npm run build` | `VITE_RUMBO_API_URL` apuntando a la API, o vacío si usas un proxy del mismo origen |

**Advertencia:** la API **no implementa CORS**. Si el frontend y la API quedan en
dominios distintos, el navegador bloqueará los `POST` con JSON (y el `OPTIONS`
previo). Hay dos salidas:

1. **Recomendada, sin tocar código:** publica el frontend detrás de un proxy que
   envíe `/api/*` al backend, para que el navegador vea un solo origen. Ejemplo
   con Nginx:

   ```nginx
   location /api/ { proxy_pass https://api.example.com/api/; }
   location / { try_files $uri /index.html; }
   ```

   En este caso compila el frontend con `VITE_RUMBO_API_URL=` vacío.

2. **Añadir CORS a la API** (cambio de código): responder `OPTIONS` y añadir
   `Access-Control-Allow-Origin` restringido al dominio del frontend.

Otras consideraciones:

- `VITE_RUMBO_API_URL` se incrusta en el build: si cambia, recompila el frontend.
- Las partidas viven en memoria del backend. Con varias réplicas, una petición
  puede caer en otra instancia y perder la partida; usa una sola instancia o
  sesiones pegajosas.
- La llave de IA sigue viviendo solo en el backend.
- El backend puede servir `dist/` aunque no lo uses. Para un backend puro puedes
  desplegarlo sin esa carpeta; la API funciona igual.

### Cualquier otra plataforma

Cloud Run, Railway, Koyeb, VPS con Docker o cualquier servicio que:

1. Construya el `Dockerfile`.
2. Inyecte `PORT` (la API lo respeta).
3. Permita configurar `RUMBO_IA_*` como variables de entorno o secretos.

No requiere volúmenes ni base de datos. Si la plataforma ofrece *health check*,
usa `/` (con `dist/` presente) o `/api/catalogo`.

---

## 13. Estructura relevante

```text
.
├── backend/
│   ├── api/
│   │   ├── servidor.ts        # entrada: carga .env, crea servicio, escucha
│   │   ├── servidor-http.ts   # adaptador HTTP (JSON, límite 64 KB)
│   │   ├── servicio.ts        # rutas y casos de uso
│   │   ├── estaticos.ts       # sirve dist/ en producción
│   │   ├── ia.ts              # proveedor de la Carta IA + fallback
│   │   ├── adk.ts             # agente Google ADK + herramienta de catálogo
│   │   ├── llm.ts             # proveedor OpenAI-compatible opcional
│   │   ├── contratos.ts       # validación zod de entradas/salidas
│   │   └── entorno.ts         # lectura de .env y puerto
│   └── datos.ts               # carga carreras/perfiles desde los CSV
├── src/
│   ├── data/                  # CSV canónicos + careers-index.json
│   ├── lib/rumbo/             # GameEngine, puntaje, combos, config
│   ├── lib/engine/            # score, reporte, explicaciones
│   ├── screens/               # Inicio, Swipe, Rumbo
│   ├── components/            # cartas, mesa, reporte, IA
│   ├── state/                 # hooks de cliente y ruteo hash
│   └── styles/                # tokens y estilos
├── tests/rumbo/               # tests del motor y de la API
├── scripts/                   # simulación, verificación, pruebas de IA
├── docs/                      # API, ADK, decisiones, despliegue
├── Dockerfile
├── render.yaml
├── .env.example
└── vite.config.ts             # proxy /api -> localhost:3001
```

---

## 14. Datos y persistencia

- **Datos**: `src/data/manantial-carreras.csv` (40 carreras) y
  `src/data/manantial-perfiles.csv` (P01–P10). `src/careers-index.json` cruza
  nombre/id con SVG, área y color.
- El **backend** lee los CSV al arrancar. Si los cambias, reinicia `npm run api`.
- El **cliente** importa el CSV como texto en el build (`?raw`). Si los cambias,
  reinicia `npm run dev` o vuelve a compilar.
- El CSV canónico es el de `src/data/`. Una copia suelta en `backend/api/` no la
  usa el runtime.
- **No hay base de datos**: las partidas se guardan en memoria del servidor y se
  pierden al reiniciar. El navegador solo conserva el `id` de la partida en
  `sessionStorage` para intentar reanudarla.
- No hay migraciones ni datos que limpiar entre ejecuciones.

---

## 15. Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| “No se pudo conectar con la API de Rumbo” | `npm run api` no está corriendo o el puerto no coincide | Arranca la API; revisa `RUMBO_API_PORT` y el proxy de `vite.config.ts` |
| `EADDRINUSE` en 3001 | Otro proceso usa el puerto | `RUMBO_API_PORT=3002 npm run api` y actualiza el proxy de Vite a `http://localhost:3002`; reinicia `npm run dev` |
| El log dice `live sin configuración completa → mock` | Falta `RUMBO_IA_API_KEY` (o el proveedor está incompleto) | Completa `.env` y reinicia la API |
| `ia:check` avisa que la API responde con la plantilla | La API se inició antes de editar `.env` | Reinicia `npm run api` (no hay recarga en caliente) |
| “No pudimos cargar el catálogo” | CSV faltante o columnas cambiadas | Revisa `src/data/` y ejecuta `node scripts/verify-engine.ts` |
| Recargar una ruta devuelve 404 | No existe `dist/index.html` o no estás usando la API | `npm run build` y luego `npm run api` |
| El contenedor no responde en 8080 | `.env` trae `RUMBO_API_PORT=3001`, que gana sobre `PORT` | Mapea `3001:3001` o usa un env file sin `RUMBO_API_PORT` |
| Las partidas desaparecen | El servidor se reinició o Render durmió | Comportamiento esperado: el estado vive en memoria |
| `npm test` falla por sintaxis TypeScript | Node demasiado antiguo | Usa Node 24+ |
| Cambié los CSV y no se refleja | Backend lee al arrancar y cliente al compilar | Reinicia API y/o Vite |
| El navegador llama a otro origen y falla | No hay CORS en la API | Usa mismo origen o un proxy; no apuntes `VITE_RUMBO_API_URL` a otro dominio sin proxy |

---

## 16. Checklist para demo

- [ ] Node 24+ (`node -v`).
- [ ] `npm ci` sin errores.
- [ ] `.env` con el modo deseado (`mock` para no gastar cuota; `live` + llave para ADK).
- [ ] `npm run api` con log `IA=...` correcto.
- [ ] `npm run dev` en otra terminal.
- [ ] Partida completa: inicio → swipe → 3 rondas → reporte.
- [ ] Si es `live`: `npm run ia:check` sin fallos.
- [ ] `npm run build`, `npm run lint`, `npm test` y `node scripts/verify-engine.ts` en verde.
- [ ] (Opcional) `docker build -t rumbo .` y prueba en `:8080`.
- [ ] La llave no aparece en el repo, en `VITE_*` ni en la imagen.

---

## 17. Documentación relacionada

- `docs/API.md` — rutas, cuerpos, errores y ejemplo de partida completa.
- `docs/ADK.md` — agente de Google ADK, herramientas y checklist de producción.
- `docs/DESPLIEGUE.md` — despliegue en Render/Fly y límites conocidos.
- `docs/DECISIONES.md` — decisiones de arquitectura y contrato de datos.
- `.env.example` — plantilla comentada de variables.
