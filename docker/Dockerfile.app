# FRAMORA API & Worker Container Image (Non-Root)
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python3-pil \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd -g 10001 framora && useradd -u 10001 -g framora -m framora
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
RUN npm run build && chown -R 10001:10001 /app

USER 10001:10001
EXPOSE 3000
CMD ["npm", "run", "start"]
