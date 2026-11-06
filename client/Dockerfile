FROM node:24-alpine AS builder
WORKDIR /app

# Match the existing Pages build, with dependencies cached separately from sources.
COPY package.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund
COPY angular.json tsconfig*.json .postcssrc.json ./
COPY client ./client
COPY shared ./shared
COPY server ./server

# Ignore any local backend override: use the browser's origin through the proxy.
# This file exists only inside the image; the Pages runtime config is untouched.
RUN mkdir -p client/public/assets \
    && printf '%s\n' '{"features":{"allowServerUrlOverride":false}}' > client/public/assets/runtime-config.json \
    && npm run build -- --base-href / --output-mode static

FROM nginx:stable-alpine AS runner
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist/app/browser /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
