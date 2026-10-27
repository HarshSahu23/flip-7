FROM node:20-alpine AS builder
WORKDIR /app

# Copy shared and server package manifests
COPY shared/package*.json ./shared/
COPY server/package*.json ./server/

RUN cd shared && npm install
RUN cd server && npm install

# Copy source code and build
COPY shared ./shared
COPY server ./server

RUN cd shared && npm run build
RUN cd server && npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/package.json ./server/package.json

EXPOSE 3000
CMD ["node", "server/dist/index.js"]
