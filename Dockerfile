# syntax=docker/dockerfile:1.7
ARG NODE_IMAGE=node:24.24.0-bookworm-slim
# Pin digest lewat Renovate/Dependabot
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:stable-alpine

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM ${NGINX_IMAGE} AS runtime
ENV FRAME_ALLOW=""
# envsubst hanya untuk variabel ini; variabel nginx ($uri, $csp)
ENV NGINX_ENVSUBST_FILTER="^FRAME_ALLOW$"
COPY nginx/templates /etc/nginx/templates
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
