# Matager EG — Testing & Deployment Guide

## Running Locally with Docker Compose
```bash
# 1. Start PostgreSQL 16 + Redis 7 + NestJS Backend
cd matager-backend
cp .env.example .env
docker compose up -d postgres redis
npx prisma migrate dev --name init
npx prisma db seed
npm run start:dev

# 2. Start Refactored Next.js Frontend
cd ../matager-egv1
cp .env.example .env.local
npm run dev
```

## Production Build & Deployment
- **Backend (`matager-backend`):** Multi-stage Alpine `Dockerfile` with non-root `nestjs` user, automatic `prisma migrate deploy` on boot, and `/api/v1/health` container healthcheck.
- **Frontend (`matager-egv1`):** Standard Next.js production build (`npm run build && npm run start`), configured exclusively via `NEXT_PUBLIC_API_URL`.
- Both applications are independently deployable (e.g., Frontend on Vercel/Cloudflare/Docker, Backend on Railway/Render/ECS/VPS + Managed PostgreSQL + Managed Redis).
