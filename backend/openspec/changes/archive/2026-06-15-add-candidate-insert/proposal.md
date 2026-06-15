## Why

El sistema ATS carece de cobertura de tests unitarios sobre el flujo de inserción de candidatos. Sin tests, los caminos críticos de validación y persistencia (errores de unicidad, fallos de BD, orquestación `validate → save → hijos`) son invisibles para CI y frágiles ante cambios. Esta change cubre ese vacío aplicando TDD con Vitest.

## What Changes

- **ADDED** Suite de tests unitarios (`backend/src/test/tests-iniciales.test.ts`) con dos familias: validación (`validator.ts`) y persistencia (`candidateService.addCandidate` + modelos Active Record).
- **ADDED** Configuración Vitest (`backend/vitest.config.ts`) con soporte TypeScript y cobertura v8.
- **ADDED** Fixtures tipados (`CandidateInput`, `makeValidCandidate`) sin uso de `any`.
- **ADDED** Documentación de prompts usados (`promts/prompts-iniciales.md`).
- No se modifican rutas, controladores, modelos ni esquema Prisma existentes.

## Capabilities

### New Capabilities

- `candidate-insert`: Capacidad de insertar un candidato en la base de datos con validación previa; cubre el ciclo completo `POST /candidates → validateCandidateData → Candidate.save() → hijos save()`, incluyendo caminos de error (email duplicado, fallo de conexión, validación fallida).

### Modified Capabilities

<!-- Ninguna: todos los requisitos de comportamiento son nuevos. -->

## Impact

- **Archivos nuevos**: `backend/vitest.config.ts`, `backend/src/test/tests-iniciales.test.ts`, `promts/prompts-iniciales.md`.
- **package.json** (`backend/`): script `"test"` pasa de `jest` a `vitest run`; se añaden `vitest` y `@vitest/coverage-v8` como devDependencies.
- **Sin cambios en código productivo**: `candidateService.ts`, `validator.ts`, `Candidate.ts` y el resto de modelos no se tocan.
- **Dependencias de tests**: los modelos `Candidate`, `Education`, `WorkExperience`, `Resume` se mockean con `vi.mock`/`vi.hoisted`; no se accede a Postgres real.
