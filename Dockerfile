# Rumbo · servicio único (estáticos + API de la Carta IA)
# La llave de Google AI Studio se inyecta en runtime, nunca en la imagen.

FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# El backend ejecuta TypeScript directamente (Node 24) y lee los CSV en runtime.
COPY --from=build /app/dist ./dist
COPY --from=build /app/backend ./backend
COPY --from=build /app/src ./src
COPY --from=build /app/tsconfig*.json ./

EXPOSE 8080
USER node
CMD ["node", "backend/api/servidor.ts"]
