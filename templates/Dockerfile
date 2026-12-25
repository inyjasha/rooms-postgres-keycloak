FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
FROM deps AS backend
COPY server.mjs .
USER node
CMD ["node","server.mjs"]
FROM deps AS build
COPY ui.jsx .
RUN ./node_modules/.bin/esbuild ui.jsx --bundle --minify --outfile=app.js
FROM nginx:alpine AS frontend
COPY --from=build /app/app.js /usr/share/nginx/html/
COPY index.html /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
