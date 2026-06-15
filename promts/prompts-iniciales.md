# Prompts utilizados — ciclo OpenSpec + TDD (add-candidate-insert)

Registro en orden de uso de los prompts empleados para completar el ciclo completo de OpenSpec y TDD sobre la capacidad de inserción de candidatos.

---

## 1. Prompt de inicio del ciclo (usuario → Claude Code)

**Contexto:** Prompt inicial que arrancó todo el ciclo. Establece el rol, objetivo, contexto de entrada, instrucciones del ciclo OpenSpec, restricciones y formato de salida.

```
# Rol
Eres un Senior Software Engineer que trabaja bajo Spec-Driven Development con OpenSpec
y aplica TDD mediante tres skills: tdd-test-writer (RED), tdd-implementer (GREEN) y
tdd-refactorer (REFACTOR). Conoces los 10 principios de buenas practicas de testing
y el ciclo /opsx:propose -> /opsx:apply -> /opsx:archive.

# Objetivo
Llevar el ciclo completo de OpenSpec para la capacidad y cumplir con la tarea detallada
en @backlog-tests-insercion-candidato.md "insertar candidato en la base de datos",
usando los escenarios de la spec como criterios de aceptacion y los tres skills TDD en
la fase de implementacion. Producir los artefactos de OpenSpec mas dos ficheros fijos.

# Instrucciones
1. PROPOSE - Ejecuta /opsx:propose add-candidate-insert. En specs/ escribe la capacidad
   candidate-insert con backlog-tests-insercion-candidato.md requisitos y escenarios
   (Given/When/Then) para: insercion valida con id generado, email invalido, campos
   obligatorios faltantes, email duplicado, fallo de escritura de la BD, y casos limite.
2. En design.md registra el stack y la frontera de mock (el repositorio o cliente de BD).
   En el delta spec marca las secciones como ADDED.
3. En tasks.md descompone cada escenario en una triada TDD: [RED] → [GREEN] → [REFACTOR].
4. GATE - Detente tras propose y pide revision humana antes de implementar.
5. APPLY - Ejecuta /opsx:apply. Sigue cada skill al pie: tests en
   backend/src/tests/tests-iniciales.test.ts; corre pnpm vitest run tras cada RED y GREEN.
6. Documenta en prompts/prompts-iniciales.md cada prompt usado, en orden de uso.
7. ARCHIVE - Cuando todos los escenarios estén en verde y refactorizados, ejecuta
   /opsx:archive para fundir el delta spec en openspec/specs/.
```

**Técnica:** Rol dual + instrucciones explícitas del ciclo + gate de revisión + restricciones negativas.

---

## 2. Prompt de exploración del repositorio (interno — antes de proponer)

**Contexto:** Antes de ejecutar `/opsx:propose`, se exploraron los archivos del repositorio para obtener la fuente de verdad del código. No fue un prompt al LLM sino comandos de lectura de ficheros.

**Archivos leídos:**
- `promts/backlog-tests-insercion-candidato.md` — especificación completa con esquema, reglas de validación, familias A y B, user stories y tickets TCK-01 a TCK-07.
- `backend/prisma/schema.prisma` — esquema de BD (tipos, unicidad de email).
- `backend/src/application/validator.ts` — reglas reales de validación y mensajes de error literales.
- `backend/src/application/services/candidateService.ts` — orquestación `validate → save → hijos`.
- `backend/src/domain/models/Candidate.ts` — modelo Active Record con su propio `PrismaClient`.
- `backend/src/domain/models/Education.ts`, `WorkExperience.ts`, `Resume.ts` — modelos hijos.
- `backend/package.json` — dependencias y script de test (entonces: `jest`).

**Resultado:** Confirmación de todos los contratos (mensajes de error literales, regla de unicidad de email, gotcha del nested-create, nombres de campos en el constructor vs. el servicio).

---

## 3. Prompt `/opsx:propose add-candidate-insert` (skill OpenSpec)

**Contexto:** Invocación del skill `openspec-propose` con argumento `add-candidate-insert`. El skill ejecuta `openspec new change` y luego `openspec instructions <artifact>` para cada artifact.

**Artifacts generados en secuencia:**

### 3a. `proposal.md`
Instrucción implícita del skill: "Create the proposal document that establishes WHY this change is needed."

Decisiones clave tomadas:
- Categorizar el cambio como "nueva suite de tests" (no modifica código productivo).
- Nueva capacidad: `candidate-insert`.
- Declarar explícitamente que Vitest reemplaza Jest (devDependency justificada por el backlog).

### 3b. `design.md`
Instrucción implícita del skill: "Create the design document that explains HOW to implement the change."

Decisiones clave documentadas:
- **D1:** Vitest sobre Jest (razón: `vi.mock` + `vi.hoisted` + sin configuración frágil de `ts-jest`).
- **D2:** Mock en la frontera modelo (no en `PrismaClient`), porque cada modelo instancia su propio cliente.
- **D3:** `vi.hoisted` para `saveMock` (evita problema de hoisting en Vitest).
- **D4:** Fixtures tipados sin `any`.
- **D5:** Umbral cobertura ≥ 80 % sobre `candidateService.ts` y `validator.ts`.
- **OQ-1 resuelto:** Vitest es devDependency → no viola "sin dependencias nuevas" de producción.

### 3c. `specs/candidate-insert/spec.md`
Instrucción implícita del skill: "Create specification files that define WHAT the system should do."

20 escenarios Given/When/Then en 4 Requirements:
1. Validar datos del candidato antes de persistir (A1–A14).
2. Persistir candidato válido y devolver entidad con id (B1, B7).
3. Persistir colecciones hijas asociadas al candidato (B2, B3, B9).
4. Mapear error de email duplicado al mensaje de negocio (B4, B5, B6).
5. Nombres con caracteres españoles son aceptados (A4).

### 3d. `tasks.md`
Instrucción implícita del skill: "Create the task list that breaks down the implementation work."

43 tareas en 4 grupos con tríadas `[RED] → [GREEN] → [REFACTOR]` por escenario.

---

## 4. Prompt de aprobación del GATE (usuario)

```
Si ejecutar
```

**Técnica:** Confirmación explícita del usuario tras la revisión de los 4 artifacts. Desbloqueó la fase APPLY.

---

## 5. Prompt de setup de Vitest (fase APPLY — TCK-01)

**Contexto:** Comandos ejecutados para configurar la infraestructura de tests.

```bash
# Instalar Vitest
pnpm add -D vitest @vitest/coverage-v8

# Crear vitest.config.ts con globals: true, environment: 'node',
# include: ['src/test/**/*.test.ts'],
# coverage: { provider: 'v8', include: [...candidateService, ...validator], thresholds: { lines: 80 } }

# Actualizar package.json: "test": "vitest run"
```

**Resultado:** Vitest 4.1.8 instalado. Script `test` actualizado.

---

## 6. Prompt de escritura de tests — skill `tdd-test-writer` (fase RED)

**Contexto:** Invocación del skill `tdd-test-writer`. La entrada fue el conjunto completo de escenarios de la spec `candidate-insert/spec.md` más los tickets TCK-02 a TCK-06 del backlog.

**Decisiones de diseño en el test:**
- **Mocks con `vi.hoisted`:** `saveCandidateMock`, `saveEducationMock`, `saveWorkExperienceMock`, `saveResumeMock` declarados antes de `vi.mock()` (necesario en Vitest 4.x por hoisting).
- **`vi.mock` con función normal** (`function(this: {...}) {...}`): Vitest 4.x exige `function` o `class`, no arrow functions, para mocks usados con `new`.
- **`mock.instances` no `mock.results`**: Para acceder a las instancias de clase creadas con `new Education()`.
- **Familia A tests `validateCandidateData` directamente**: Sin necesidad de pasar por `addCandidate`; aísla la lógica de validación.
- **Familia B tests a través de `addCandidate`**: Con modelos completamente mockeados; SUT = el servicio.

**Archivo destino:** `backend/src/test/ tests-iniciales.test.ts` (nombre con espacio, tal como existe en el repo).

---

## 7. Corrección de mocks — fase GREEN (iteración 1)

**Contexto:** Primera ejecución de `pnpm test` con los tests escritos. Error:

```
TypeError: () => ({...}) is not a constructor
[vitest] The vi.fn() mock did not use 'function' or 'class' in its implementation
```

**Causa raíz:** `vi.fn().mockImplementation(() => ({...}))` usa arrow function. Vitest 4.x no permite arrow functions como constructores.

**Fix aplicado:** Cambiar todas las factories de `vi.mock` de arrow functions a `function(this: {...}) { ... }`.

**Iteración 2 — `vi.fn<[], T>` → `vi.fn<() => T>`:**
Vitest 4.x cambió la firma de tipos de `vi.fn<Args[], Return>` a `vi.fn<FnType>`. Corregido para eliminar errores TypeScript TS2558.

**Resultado:** 25/25 tests en verde. Cobertura: 84.7% líneas (umbral 80% superado).

---

## 8. Prompt de refactor — skill `tdd-refactorer` (fase REFACTOR)

**Contexto:** Suite en verde. Olores identificados:
1. Comentarios redundantes `// A1:`, `// B2:` etc. antes de cada `it()` (duplican el nombre del test).
2. `phone: _phone` → `phone: _` (convención estándar para variables destructuradas ignoradas).

**Cambios aplicados:**
- Eliminados ~18 comentarios redundantes (uno por test).
- Renombrado `_phone` → `_` en destructuring A7.

**Resultado post-refactor:** 25/25 verde. Sin cambio de comportamiento.

---

## 9. Prompt de cobertura — ajuste de scope (fase APPLY — TCK-07)

**Contexto:** `pnpm test --coverage` falló al umbral global porque `fileUploadService.ts` (0%) estaba incluido en el glob `src/application/**`.

**Fix:** Narrowing del `include` en `vitest.config.ts` para cubrir solo los archivos del SUT:
```typescript
include: [
  'src/application/services/candidateService.ts',
  'src/application/validator.ts',
]
```

**Resultado:** Cobertura total 84.7% (statements), 84.41% (branches), 100% (functions), 84.7% (lines). Umbral 80% superado en todos los ejes.

---

## Resumen de técnicas de prompt efectivas

| Técnica | Dónde se aplicó | Impacto |
|---------|-----------------|---------|
| Rol dual + contexto de código real | Prompt inicial | Evitó inventar esquemas/mensajes; todos los literales vienen del código |
| Lectura del código antes de proponer | Fase EXPLORE | Detectó gotcha del nested-create y el modo edición |
| Gate de revisión humana | Tras PROPOSE | El usuario validó los 20 escenarios antes de implementar |
| `vi.hoisted` + `function` constructor | Tests Familia B | Requisito de Vitest 4.x para mocks de clases |
| Fixtures tipados sin `any` | Todo el test file | TypeScript strict sin fricciones |
| Scope narrow de cobertura | vitest.config.ts | Umbral real sobre los archivos bajo prueba, no sobre todo `application/` |
