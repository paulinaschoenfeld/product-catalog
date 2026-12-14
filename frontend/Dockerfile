FROM node:24-alpine AS build
WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:stable-alpine AS runtime
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /workspace/dist/ /usr/share/nginx/html/
ENV API_PROXY_READ_TIMEOUT=600s \
    API_PROXY_SEND_TIMEOUT=600s \
    NGINX_ENVSUBST_FILTER=^API_PROXY_
EXPOSE 80
