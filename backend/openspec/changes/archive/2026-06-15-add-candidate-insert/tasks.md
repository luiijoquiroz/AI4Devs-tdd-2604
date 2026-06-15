## 1. Setup: Vitest + TypeScript

- [ ] 1.1 Instalar `vitest` y `@vitest/coverage-v8` como devDependencies en `backend/package.json`
- [ ] 1.2 Crear `backend/vitest.config.ts` con `globals: true`, `environment: 'node'`, include `src/test/**/*.test.ts`, cobertura v8 umbral ≥ 80 % en `application/`
- [ ] 1.3 Actualizar script `"test"` en `backend/package.json` de `jest` a `vitest run`
- [ ] 1.4 Verificar que `pnpm test` arranca sin errores (suite vacía debe pasar)

## 2. Familia A — Validación: tríadas TDD

### A1 — Payload válido no lanza error

- [ ] 2.1 [RED] Escribir test A1 en `tests-iniciales.test.ts`: `addCandidate` con payload completo válido no rechaza
- [ ] 2.2 [GREEN] Confirmar que el test pasa (validador ya implementado; ajustar mock de `Candidate` si es necesario)
- [ ] 2.3 [REFACTOR] Extraer fixture `makeValidCandidate` si hay duplicación

### A2 — firstName ausente → `Invalid name`

- [ ] 2.4 [RED] Escribir test A2: `addCandidate({ ...valid, firstName: '' })` rechaza con `'Invalid name'`
- [ ] 2.5 [GREEN] Confirmar que el test pasa con la validación existente
- [ ] 2.6 [REFACTOR] Asegurar que el fixture es reutilizable con overrides

### A5 — Email mal formado → `Invalid email`

- [ ] 2.7 [RED] Escribir test A5: `addCandidate({ ...valid, email: 'no-es-email' })` rechaza con `'Invalid email'`
- [ ] 2.8 [GREEN] Confirmar pasa
- [ ] 2.9 [REFACTOR] Sin cambios si el test ya es claro

### A6 — Teléfono fuera de regex español → `Invalid phone`

- [ ] 2.10 [RED] Escribir test A6: `phone: '12345678'` rechaza con `'Invalid phone'`
- [ ] 2.11 [GREEN] Confirmar pasa
- [ ] 2.12 [REFACTOR] Limpiar si hay magic strings repetidos

### A7 — Teléfono ausente (opcional) → válido

- [ ] 2.13 [RED] Escribir test A7: payload sin `phone` no lanza error
- [ ] 2.14 [GREEN] Confirmar pasa
- [ ] 2.15 [REFACTOR] Revisar solapamiento con A1; eliminar si redundante

### A8 — Dirección > 100 chars → `Invalid address`

- [ ] 2.16 [RED] Escribir test A8: `address` de 101 chars rechaza con `'Invalid address'`
- [ ] 2.17 [GREEN] Confirmar pasa
- [ ] 2.18 [REFACTOR] Usar helper `'a'.repeat(101)` en lugar de string literal largo

### A10 — `education.startDate` formato incorrecto → `Invalid date`

- [ ] 2.19 [RED] Escribir test A10: `educations[0].startDate: '14-06-2026'` rechaza con `'Invalid date'`
- [ ] 2.20 [GREEN] Confirmar pasa
- [ ] 2.21 [REFACTOR] Sin cambios si el test ya es claro

### A11 — `workExperience.description` > 200 → `Invalid description`

- [ ] 2.22 [RED] Escribir test A11: `description` de 201 chars rechaza con `'Invalid description'`
- [ ] 2.23 [GREEN] Confirmar pasa
- [ ] 2.24 [REFACTOR] Sin cambios si el test ya es claro

### A12 — CV sin `filePath` → `Invalid CV data`

- [ ] 2.25 [RED] Escribir test A12: `cv: { fileType: 'pdf' }` rechaza con `'Invalid CV data'`
- [ ] 2.26 [GREEN] Confirmar pasa
- [ ] 2.27 [REFACTOR] Sin cambios si el test ya es claro

### A13 — Modo edición (`data.id` presente) omite validación

- [ ] 2.28 [RED] Escribir test A13: payload con `id` presente y `firstName` vacío no lanza error
- [ ] 2.29 [GREEN] Confirmar pasa
- [ ] 2.30 [REFACTOR] Sin cambios si el test ya es claro

### A14 — Campos opcionales ausentes → válido

- [ ] 2.31 [RED] Escribir test A14: payload sin `phone`, `address`, `educations`, `cv` no lanza error
- [ ] 2.32 [GREEN] Confirmar pasa (solapamiento parcial con A1; mantener si cubre ramas distintas)
- [ ] 2.33 [REFACTOR] Consolidar fixtures comunes si hay duplicación visible

## 3. Familia B — Persistencia: tríadas TDD

### B1 — Candidato válido sin hijos se persiste y devuelve id

- [ ] 3.1 [RED] Declarar `saveMock` con `vi.hoisted`; `vi.mock` de `Candidate`; escribir test B1: `save` llamado 1 vez, resultado tiene `id`
- [ ] 3.2 [GREEN] Configurar `saveMock.mockResolvedValue({ id: 1 })` en `beforeEach`; confirmar pasa
- [ ] 3.3 [REFACTOR] Extraer el mock de `Candidate` a bloque `beforeEach`/`afterEach` limpio

### B7 — Validación precede a persistencia

- [ ] 3.4 [RED] Escribir test B7: spy sobre `validateCandidateData`; confirmar que se invoca antes de `save`
- [ ] 3.5 [GREEN] Confirmar pasa (el servicio ya llama validate primero)
- [ ] 3.6 [REFACTOR] Sin cambios si el spy ya está bien configurado

### B8 — Datos inválidos no llegan a persistencia

- [ ] 3.7 [RED] Escribir test B8: payload con email inválido → `addCandidate` rechaza y `saveMock` no se llama
- [ ] 3.8 [GREEN] Confirmar pasa
- [ ] 3.9 [REFACTOR] Sin cambios si el test ya es claro

### B4 — Email duplicado (P2002) → mensaje de negocio

- [ ] 3.10 [RED] `saveMock.mockRejectedValueOnce(Object.assign(new Error('Unique'), { code: 'P2002' }))`; test: rechaza con `'The email already exists in the database'`
- [ ] 3.11 [GREEN] Confirmar pasa (catch P2002 ya implementado en el servicio)
- [ ] 3.12 [REFACTOR] Sin cambios si el test ya es claro

### B5 — Error de conexión se re-lanza sin modificar

- [ ] 3.13 [RED] `saveMock.mockRejectedValueOnce(new Error('DB down'))`; test: rechaza con el mismo mensaje
- [ ] 3.14 [GREEN] Confirmar pasa (el catch genérico re-lanza)
- [ ] 3.15 [REFACTOR] Sin cambios si el test ya es claro

### B2 — Colecciones hijas (educations) persistidas con `candidateId`

- [ ] 3.16 [RED] `vi.mock` de `Education`; `educationSaveMock`; test B2: 2 educations → `Education.save()` x2 con `candidateId` correcto
- [ ] 3.17 [GREEN] Confirmar pasa (bucle del servicio ya hace esto)
- [ ] 3.18 [REFACTOR] Consolidar mocks de modelos hijos en un bloque compartido

### B3 — CV no vacío persiste Resume

- [ ] 3.19 [RED] `vi.mock` de `Resume`; `resumeSaveMock`; test B3: `cv` presente → `Resume.save()` x1 con `candidateId`
- [ ] 3.20 [GREEN] Confirmar pasa
- [ ] 3.21 [REFACTOR] Sin cambios si el test ya es claro

### B6 — Fallo en hijo propaga el error

- [ ] 3.22 [RED] `educationSaveMock.mockRejectedValueOnce(new Error('hijo falla'))`; test B6: `addCandidate` rechaza con ese error
- [ ] 3.23 [GREEN] Confirmar pasa
- [ ] 3.24 [REFACTOR] Sin cambios si el test ya es claro

### B9 — Nested-create del modelo candidato no se activa

- [ ] 3.25 [RED] Escribir test B9: verificar que el objeto pasado al constructor de `Candidate` no contiene `educations`/`workExperiences` como arrays poblados (gotcha documentado en el backlog)
- [ ] 3.26 [GREEN] Confirmar pasa
- [ ] 3.27 [REFACTOR] Sin cambios si el test ya es claro

## 4. Cobertura y documentación

- [ ] 4.1 Ejecutar `pnpm test --coverage`; verificar umbral ≥ 80 % en `application/services/candidateService.ts`
- [ ] 4.2 Completar `promts/prompts-iniciales.md` con los prompts usados en orden
- [ ] 4.3 Revisar que el archivo `"backend/src/test/ tests-iniciales.test.ts"` (con espacio) es descubierto por el glob de Vitest
