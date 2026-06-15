## Context

El backend sigue un patrón Active Record: cada modelo (`Candidate`, `Education`, `WorkExperience`, `Resume`) instancia su propio `PrismaClient` y expone `save()`. El servicio `addCandidate` orquesta: valida → crea `Candidate` → guarda hijos en bucle. Los modelos no son anémicos y la lógica de mapeo de errores Prisma vive en ellos.

**Stack actual:** Node.js 20, TypeScript 4.9, Express 4, Prisma 5 (PostgreSQL). Tests actuales: `jest` + `ts-jest` (sin configuración real comprometida). La instrucción del backlog exige migrar a **Vitest** con API compatible Jest.

**Frontera de mock:** el acceso a Prisma/BD vive dentro de los métodos `save()` de cada modelo. Los tests unitarios mockean los modelos completos (con `vi.mock`) en la frontera modelo↔servicio; no se llega a `PrismaClient`.

## Goals / Non-Goals

**Goals:**
- Añadir suite Vitest funcional en `backend/src/test/tests-iniciales.test.ts` con ≥ 1 test de las dos familias (A: validación, B: persistencia).
- Cubrir escenarios: inserción válida, email duplicado (P2002), fallo de conexión, validación fallida no llega a persistencia, colecciones hijas, modo edición (`data.id`).
- Configurar `vitest.config.ts` con `globals: true`, `environment: 'node'`, cobertura v8 (umbral ≥ 80 % en `application/`).
- Documentar los prompts en `promts/prompts-iniciales.md`.

**Non-Goals:**
- Modificar código productivo (`candidateService.ts`, `validator.ts`, modelos, rutas).
- Añadir tests de integración ni e2e.
- Migrar toda la suite a Vitest si existieran otros tests de Jest.
- Cambiar esquema Prisma o contratos de API.

## Decisions

### D1 — Vitest sobre Jest
**Decisión:** Reemplazar el script `test` de Jest por Vitest.  
**Razón:** El backlog lo exige explícitamente (`vi.mock`, `vi.hoisted`). Vitest resuelve el problema de hoisting de mocks ESM sin transformación adicional. `ts-jest` requiere configuración frágil con TS 4.9; Vitest la simplifica.  
**Alternativa descartada:** Mantener Jest + `ts-jest` — requeriría `moduleNameMapper` para mocks de módulos CJS, más configuración y no cumpliría el DoD del backlog.

### D2 — Mock en la frontera modelo (no en PrismaClient)
**Decisión:** `vi.mock('../../domain/models/Candidate')` (y Education, WorkExperience, Resume) en lugar de mockear `PrismaClient`.  
**Razón:** Los modelos instancian su propio `PrismaClient` en módulo-scope (`const prisma = new PrismaClient()`); mockear PrismaClient requeriría interceptar ese constructor. Mockear el módulo completo del modelo es más limpio y aísla el SUT (el servicio) de la infraestructura.  
**Alternativa descartada:** `jest.mock('@prisma/client')` — más frágil, acopla los tests a la API interna de Prisma.

### D3 — vi.hoisted para saveMock
**Decisión:** Usar `vi.hoisted` para declarar `saveMock` antes del hoisting de `vi.mock`.  
**Razón:** `vi.mock` se eleva al inicio del archivo; las referencias a variables externas no están disponibles en ese momento sin `vi.hoisted`. Es el patrón oficial de Vitest para este caso.

### D4 — Fixtures tipados sin `any`
**Decisión:** Definir `CandidateInput`, `EducationInput`, `WorkExperienceInput`, `CvInput` con tipos explícitos en el propio archivo de test (sin fichero de fixtures separado para simplificar).  
**Razón:** Evita `any` en los dobles y garantiza que los tests rompan si el contrato del servicio cambia de forma incompatible.

### D5 — Cobertura: candidateService.ts como objetivo
**Decisión:** Umbral de cobertura de líneas ≥ 80 % sobre `src/application/services/candidateService.ts`.  
**Razón:** Es el SUT principal; los modelos no se prueban directamente (mockeados).

## Risks / Trade-offs

| Riesgo | Mitigación |
|--------|-----------|
| `vi.mock` con módulos CJS puede necesitar `factory` explícita | Usar siempre la forma `vi.mock(path, () => ({ ... }))` con factory; probar en RED que el mock efectivamente intercepta |
| `PrismaClientInitializationError` es una clase de `@prisma/client`; instanciarla en tests puede fallar | En tests B5, simular el error con `Object.assign(new Error(...), { name: 'PrismaClientInitializationError' })` y verificar que el modelo re-lanza correctamente |
| El script `test` actual apunta a `jest`; cambiarlo a `vitest run` rompe si hay otros tests Jest | No hay otros tests comprometidos; el cambio es seguro en este punto |
| Nombre del archivo con espacio (`" tests-iniciales.test.ts"`) puede causar problemas en CLI | Mantener la ruta exacta con comillas en scripts; es una restricción del repo |

## Open Questions

- **OQ-1 (resuelto):** ¿Se puede añadir Vitest como dependencia? → Sí, la restricción "sin dependencias nuevas" se refiere a producción; Vitest es devDependency y está especificado en el backlog.
- **OQ-2 (resuelto):** ¿Email único? → Sí, `@unique` en `schema.prisma:21` y mapeo P2002 en `candidateService.ts:48-50`.
- **OQ-3 (abierta):** El archivo de test tiene un espacio en el nombre (`" tests-iniciales.test.ts"`). Vitest lo descubrirá solo con el glob `src/test/**/*.test.ts`; verificar en TCK-01.
