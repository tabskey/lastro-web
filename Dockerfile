FROM docker.io/library/node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM docker.io/nginxinc/nginx-unprivileged:1.29-alpine
# host:port of each backend (upstream blocks need no URL scheme); defaults match the compose service names
ENV CUSTOMERS_UPSTREAM=customers:8080 \
    PROPOSALS_UPSTREAM=proposals:8080 \
    CARDS_UPSTREAM=cards:8080 \
    NGINX_ENVSUBST_FILTER=_UPSTREAM$
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 8080
