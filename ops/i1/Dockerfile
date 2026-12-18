# I1 · Puerta privada + aplicación web de ETNARA (frontend ca49174), solo para el entorno aislado de validación.
# Contexto de construcción: la raíz del repositorio. La aplicación se compila sin cambios, con la API en /api (misma
# procedencia, a través de la puerta). Ningún secreto entra en la imagen: todo llega por variables selladas de Railway.
FROM node:22-bookworm-slim AS construccion
WORKDIR /src
COPY frontend-v23/package.json frontend-v23/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend-v23/ ./
ENV VITE_API_URL=/api
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /puerta
COPY ops/i1/puerta.mjs ./puerta.mjs
COPY --from=construccion /src/dist /srv/app
ENV NODE_ENV=production STATIC_DIR=/srv/app I1_DATOS_DIR=/datos
EXPOSE 8080
CMD ["node", "puerta.mjs"]
