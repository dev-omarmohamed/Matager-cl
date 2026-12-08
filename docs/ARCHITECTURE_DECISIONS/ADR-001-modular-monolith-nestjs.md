# ADR-001: Modular Monolith with NestJS

- **Status:** Accepted
- **Date:** 2026-12-07

## Context
`matager-egv1` currently has no dedicated backend; business logic is split across browser components, Firebase RTDB/Firestore, `localStorage`, and 6 Next.js API routes. We need a production-ready backend that acts as the central authority for all business workflows without unnecessary operational overhead.

## Decision
Build `matager-backend` as a **NestJS Modular Monolith** written in strict TypeScript, located alongside `matager-egv1/`.

## Rationale
- NestJS enforces clear module boundaries, dependency injection, DTO validation (`class-validator`), OpenAPI generation (`@nestjs/swagger`), and guard/interceptor pipelines out of the box.
- A modular monolith avoids distributed transaction complexity, network hops, and deployment overhead of microservices while keeping domain modules cleanly decoupled so any module (e.g., Payments or Analytics) could be extracted later if scale demands it.

## Consequences
- Single deployable artifact (`Dockerfile` + `docker-compose.yml`).
- Strict rule: modules communicate via exported services, never by reaching into another module's internal tables without explicit domain boundaries.
