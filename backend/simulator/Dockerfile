FROM node:20-alpine

WORKDIR /app

# Instalar solo dependencias de producción (dotenv está en el backend)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY simulator/ ./simulator/

CMD ["node", "simulator/simulator.js"]
