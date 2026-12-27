FROM node:20-alpine

# NEXT_PUBLIC_* 变量在 `next build` 时被内联进产物，必须在构建阶段传入。
# 运行期改 environment 不会生效 —— 改这个值必须重新 `docker compose build frontend`。
# 取值应为浏览器可达的入口（如 https://api.example.com 或 https://example.com）。
ARG NEXT_PUBLIC_API_BASE=http://localhost:8000
ENV NEXT_PUBLIC_API_BASE=$NEXT_PUBLIC_API_BASE

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "run", "start"]
