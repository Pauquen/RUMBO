# Desplegar Rumbo

Rumbo se despliega como **un solo servicio**: el mismo proceso Node sirve el
build de Vite (`dist/`) y la API de la Carta IA (`/api/*`), incluido el agente de
Google ADK. No hace falta CORS ni una segunda URL.

| Pieza | Archivo |
|---|---|
| Imagen | `Dockerfile` (multi-stage: build de Vite + runtime Node 24) |
| Estáticos | `backend/api/estaticos.ts`, activado si existe `dist/index.html` |
| Blueprint de Render | `render.yaml` |
| Variables | `.env.example` (la llave solo como secreto del panel) |

El servidor escucha en `PORT` si la plataforma lo inyecta; en local usa
`RUMBO_API_PORT` (3001).

## Opción recomendada: Render

1. Sube el repo a GitHub (hoy `main` no tiene remoto configurado):

   ```bash
   git remote add origin git@github.com:<usuario>/rumbo.git
   git push -u origin main
   ```

2. En [render.com](https://render.com) elige **New → Blueprint** y apunta al
   repo: Render lee `render.yaml` y crea el servicio `rumbo` con Docker.
3. En **Environment** pega `RUMBO_IA_API_KEY` con la llave de Google AI Studio.
   Los demás valores ya vienen del blueprint (`adk`, `gemini-3.5-flash-lite`).
4. Espera el deploy y verifica:
   - `https://<servicio>.onrender.com/` carga el juego.
   - El log de arranque dice `IA=adk · gemini-3.5-flash-lite · web=dist`.
   - `https://<servicio>.onrender.com/api/catalogo` responde JSON.

## Alternativa: Fly.io

```bash
fly launch --no-deploy      # detecta el Dockerfile
fly secrets set RUMBO_IA_MODE=live RUMBO_IA_PROVIDER=adk \
  RUMBO_IA_MODEL=gemini-3.5-flash-lite RUMBO_IA_API_KEY=<llave>
fly deploy
```

Cualquier plataforma que construya el `Dockerfile` y permita variables de
entorno sirve igual (Cloud Run, Koyeb, Railway, VPS con Docker).

## Probar la imagen en local

```bash
docker build -t rumbo .
docker run --rm -p 8080:8080 --env-file .env rumbo
# http://localhost:8080  (el .env local apunta a Google ADK)
```

## Límites conocidos

- **Partidas en memoria**: un reinicio o el *sleep* del plan gratuito de Render
  pierde las partidas en curso. El cliente lo detecta y vuelve a abrir la mesa
  con la mano que salió del swipe (`src/state/useRumbo.ts`); no se rompe la app,
  pero se pierde el avance.
- **Arranque en frío**: la API precalienta el agente al iniciar, así que la
  primera carta no paga el costeo inicial de ADK.
- **Costo del modelo**: cada consejo, chat o evaluación es una llamada a Gemini.
  Revisa la cuota de tu llave en AI Studio antes de una demo abierta.
- La llave **nunca** va en `VITE_*` ni en la imagen: solo como variable de
  entorno del servicio.
