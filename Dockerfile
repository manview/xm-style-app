FROM node:22-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .
RUN mkdir -p /app/data

ENV HOST=0.0.0.0
ENV PORT=5173
ENV DB_PATH=/app/data/xm.db
VOLUME ["/app/data"]
EXPOSE 5173

CMD ["node", "server.mjs"]
