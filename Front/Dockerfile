# Servidor de desarrollo de Expo (Metro) para usar con Expo Go.
FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 8081

# REACT_NATIVE_PACKAGER_HOSTNAME (la IP del host en la LAN) lo pasa
# docker compose: es la IP que Expo Go usa para bajar el bundle y la que
# services/api.ts toma para llegar al backend.
CMD ["npx", "expo", "start", "--port", "8081"]
