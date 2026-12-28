# One file, two images:  --target api  and  --target web
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prisma.config.ts ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci

FROM deps AS api
COPY database database
COPY backend backend
RUN npx prisma generate && npm run build -w backend && mkdir -p backend/uploads backend/.outbox && chown -R node:node backend/uploads backend/.outbox
USER node
EXPOSE 4000
CMD ["node", "backend/dist/server.js"]

FROM deps AS web-build
ARG API_URL=http://api:4000
ENV API_URL=$API_URL NEXT_TELEMETRY_DISABLED=1
COPY frontend frontend
RUN npm run build -w frontend

FROM deps AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=web-build --chown=node:node /app/frontend frontend
USER node
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "frontend"]
