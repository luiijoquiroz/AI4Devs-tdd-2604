# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

LTI Talent Tracking System: a two-package repo with an Express + TypeScript + Prisma backend (`backend/`) and a Create React App frontend (`frontend/`). The current focus of work is **TDD on the candidate-insertion flow** (see `promts/` and `backend/src/test/`).

Package manager is **pnpm** (root `packageManager` field pins it); the README still says `npm`, but lockfiles and workspace files are pnpm. Prefer `pnpm`.

## Commands

Backend (run from `backend/`):
- `pnpm dev` — hot-reload dev server via `ts-node-dev` (port **3010**)
- `pnpm build` — `tsc` to `dist/`
- `pnpm start` — run compiled `dist/index.js`
- `pnpm test` — Jest. **Note:** no `jest.config` is committed and TS is involved, so a `ts-jest` config is required for the suite to run; add one when working on tests.
- `pnpm prisma:generate` — regenerate Prisma client after schema changes
- `npx prisma migrate dev` — apply migrations (run from `backend/`)

Frontend (run from `frontend/`):
- `pnpm start` — dev server (port **3000**)
- `pnpm build` — production build
- `pnpm test` — `jest --config jest.config.js` (config file is not yet present)

Database:
- `docker-compose up -d` (from repo root) — starts PostgreSQL using `DB_*` vars from `.env`

Run a single backend test: `pnpm test -- -t "<test name>"` or `pnpm test -- path/to/file.test.ts`.

## Backend architecture

Layered (DDD-flavored) under `backend/src/`, but with an **Active Record** twist — domain models talk to the database directly:

- `routes/candidateRoutes.ts` → `presentation/controllers/candidateController.ts` → `application/services/candidateService.ts` → `domain/models/*`
- **Domain models are not anemic.** Each model in `domain/models/` (`Candidate`, `Education`, `WorkExperience`, `Resume`) instantiates its **own** `PrismaClient` and exposes `save()` (create vs. update branches on presence of `id`). `candidateService.addCandidate` orchestrates: validate → `new Candidate().save()` → then loop-save child educations/experiences/resume with the returned `candidateId`.
- **Validation** lives in `application/validator.ts` (regex-based). Notable domain rules: `PHONE_REGEX` is Spanish-format (`^(6|7|9)\d{8}$`); names allow Spanish accents; max-lengths mirror the Prisma `@db.VarChar` limits. When `data.id` is present, validation is skipped (edit mode).
- **Error mapping convention:** services/models translate Prisma errors into thrown `Error`s — `P2002` → "email already exists", `P2025` → record-not-found, `PrismaClientInitializationError` → DB-connection message. The route layer maps thrown `Error` → HTTP **400**, unknown → **500**.
- **Prisma injection:** `index.ts` attaches a shared `PrismaClient` to `req.prisma` via middleware, but models also create their own clients — both patterns coexist.
- **File uploads:** `application/services/fileUploadService.ts` uses `multer` on `POST /upload`, accepting only PDF/DOCX, 10MB max, writing to `../uploads/`. The candidate payload references an uploaded file via `cv: { filePath, fileType }`.

### Gotchas
- Two entry points named `addCandidate` exist: the controller re-exports the service function (used by routes) **and** defines `addCandidateController`. Check which one a change should touch.
- CORS is hard-locked to `http://localhost:3000` in `index.ts`.
- The Prisma schema is at `backend/prisma/schema.prisma`; the **root** `package.json` points Prisma there, so root-level `npx prisma` works too.

## Data model

`Candidate` (1)→(N) `Education`, `WorkExperience`, `Resume`. `Candidate.email` is unique. Child tables carry a `candidateId` FK. See `backend/prisma/schema.prisma`.

## Frontend

CRA + React 18 + React-Bootstrap + `react-router-dom`. Source is mostly plain `.js` (e.g. `components/AddCandidateForm.js`, `RecruiterDashboard.js`, `FileUploader.js`; API calls in `services/candidateService.js`) despite TypeScript being configured. The frontend posts candidates to the backend at `localhost:3010`.
