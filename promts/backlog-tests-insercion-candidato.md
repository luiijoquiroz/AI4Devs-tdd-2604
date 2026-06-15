# Documentación ágil — Suite de tests unitarios: "Insertar candidato en la base de datos"

> Stack de testing: **Vitest** con API compatible Jest (`describe` / `it` / `expect`; dobles con **`vi`**, no `jest`). Lenguaje: Node.js + TypeScript.
> Funcionalidad bajo prueba: inserción de candidatos (`POST /candidates` → `candidateService.addCandidate` → modelos Active Record con `save()`).
> Fuente: código del backend (`schema.prisma`, `validator.ts`, `candidateService.ts`, `domain/models/Candidate.ts`).

---

## Hechos verificados del código (sin suposiciones)

Revisado directamente sobre el repositorio; cada regla cita su origen.

### Esquema de datos — `backend/prisma/schema.prisma`

| Modelo | Campo | Tipo / Restricción |
|--------|-------|--------------------|
| **Candidate** | `id` | `Int` autoincrement (PK) |
| | `firstName` | `String` `@db.VarChar(100)` — obligatorio |
| | `lastName` | `String` `@db.VarChar(100)` — obligatorio |
| | `email` | `String` `@unique @db.VarChar(255)` — obligatorio, **único** |
| | `phone` | `String?` `@db.VarChar(15)` — opcional |
| | `address` | `String?` `@db.VarChar(100)` — opcional |
| | `educations` / `workExperiences` / `resumes` | relaciones 1→N |
| **Education** | `institution` VarChar(100), `title` VarChar(250), `startDate` DateTime, `endDate` DateTime?, `candidateId` | |
| **WorkExperience** | `company` VarChar(100), `position` VarChar(100), `description?` VarChar(200), `startDate` DateTime, `endDate?`, `candidateId` | |
| **Resume** | `filePath` VarChar(500), `fileType` VarChar(50), `uploadDate` DateTime, `candidateId` | |

### Reglas de validación — `backend/src/application/validator.ts`

- `validateCandidateData(data)` **omite toda validación si `data.id` está presente** (modo edición) — `validator.ts:81-84`.
- **Nombre** (`firstName`, `lastName`): obligatorio, longitud **2–100**, `NAME_REGEX = /^[a-zA-ZñÑáéíóúÁÉÍÓÚ ]+$/` → error `'Invalid name'`.
- **Email**: obligatorio, `EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/` → error `'Invalid email'`.
- **Phone**: opcional; si viene, debe cumplir `PHONE_REGEX = /^(6|7|9)\d{8}$/` → error `'Invalid phone'`.
- **Address**: opcional; si viene, `length > 100` → error `'Invalid address'`.
- **Education** (por cada item): `institution` obligatorio y ≤100, `title` obligatorio y **≤100** (el validador usa 100 aunque el esquema permita VarChar(250) — discrepancia real), `startDate` con `DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/`, `endDate` opcional con mismo formato → errores `'Invalid institution'` / `'Invalid title'` / `'Invalid date'`.
- **WorkExperience** (por cada item): `company` ≤100, `position` ≤100, `description` opcional ≤200, `startDate` formato fecha → errores `'Invalid company'` / `'Invalid position'` / `'Invalid description'`.
- **CV**: validado solo si `data.cv && Object.keys(data.cv).length > 0`; exige `filePath` y `fileType` string → error `'Invalid CV data'`.

### Orquestación de persistencia — `candidateService.addCandidate` (`candidateService.ts`)

1. `validateCandidateData(candidateData)`; si lanza, se re-lanza como `new Error(error)` — `candidateService.ts:9-12`.
2. `new Candidate(candidateData)` → `candidate.save()`; se toma `savedCandidate.id` — `candidateService.ts:14-17`.
3. Bucles que crean **cada hijo con su propio modelo** (`new Education(...).save()`, etc.), fijando `candidateId` antes de guardar — `candidateService.ts:20-45`.
4. `catch`: si `error.code === 'P2002'` → `throw new Error('The email already exists in the database')`; cualquier otro error se re-lanza — `candidateService.ts:47-54`.

### Mapeo de errores en el modelo — `domain/models/Candidate.ts`

- `Candidate.save()` ramifica en `update` (si hay `id`) vs `create` — `Candidate.ts:76-110`.
- `Prisma.PrismaClientInitializationError` → `throw new Error('No se pudo conectar con la base de datos...')` (en ambas ramas) — `Candidate.ts:103-105`.
- `error.code === 'P2025'` → `'No se pudo encontrar el registro del candidato...'` (solo rama `update`) — `Candidate.ts:88-90`.

### Gotcha verificado (relevante para los tests)

El `create` anidado de hijos dentro de `Candidate.save()` (`Candidate.ts:42-74`) **no se activa en el flujo del servicio**: el constructor lee `data.education` / `data.workExperience` (singular) y `data.resumes`, pero `addCandidate` pasa `educations` / `workExperiences` / `cv` (otros nombres). Por eso esas colecciones llegan vacías al constructor y los hijos se persisten exclusivamente por el **bucle por-hijo** del servicio. Los tests de la familia B deben verificar la persistencia hija vía los `save()` de `Education`/`WorkExperience`/`Resume`, **no** vía el nested-create del candidato.

### Únicos puntos no determinados (declarados como supuesto)

- **SUP-1 — Tipo de entrada del servicio:** `addCandidate(candidateData: any)` no expone una interfaz tipada. Para los fixtures de test definimos un tipo propio `CandidateInput` (sin `any`) que refleja el esquema verificado.

---

## 1. Tests relevantes identificados (por familia)

### Familia A — Recepción y validación de los datos del formulario (`validator.ts`)

| # | Caso | Tipo | Resultado esperado |
|---|------|------|--------------------|
| A1 | Payload completo y válido (con/sin hijos) | Válido | No lanza error |
| A2 | Falta `firstName` o `lastName` | Inválido / faltante | `Error('Invalid name')` |
| A3 | `firstName` con longitud < 2 o > 100, o carácter no permitido | Borde | `Error('Invalid name')` |
| A4 | Nombre con acentos/ñ (`José Ramón`, `Begoña`) | Borde válido | No lanza error |
| A5 | `email` mal formado (`pepe@`, `pepe.com`) o vacío | Inválido / formato | `Error('Invalid email')` |
| A6 | `phone` fuera de `^(6|7|9)\d{8}$` (`12345678`, `600`) | Borde / formato | `Error('Invalid phone')` |
| A7 | `phone` ausente (opcional) o válido (`612345678`) | Borde válido | No lanza error |
| A8 | `address` con longitud > 100 | Borde | `Error('Invalid address')` |
| A9 | `education` con `institution`/`title` ausente o `title` > 100 | Inválido | `Error('Invalid institution' \| 'Invalid title')` |
| A10 | `education.startDate` con formato ≠ `YYYY-MM-DD` | Formato | `Error('Invalid date')` |
| A11 | `workExperience.description` > 200 | Borde | `Error('Invalid description')` |
| A12 | `cv` no vacío sin `filePath`/`fileType` | Inválido | `Error('Invalid CV data')` |
| A13 | `data.id` presente → **modo edición** | Borde | Omite toda validación aunque falten campos |
| A14 | Campos opcionales ausentes (`phone`, `address`, `educations`, `cv`) | Válido | No lanza error |

### Familia B — Guardado / persistencia (`candidateService.addCandidate` + modelos)

| # | Caso | Tipo | Resultado esperado |
|---|------|------|--------------------|
| B1 | Candidato válido sin hijos → persiste y devuelve la entidad con `id` | Válido | `Candidate.save()` llamado 1 vez; retorna `savedCandidate` con `id` |
| B2 | Candidato con `educations` y `workExperiences` | Válido | Cada hijo se guarda con su propio `save()` y `candidateId = savedCandidate.id` |
| B3 | Candidato con `cv` no vacío | Válido | `Resume.save()` con `filePath`/`fileType` y `candidateId` |
| B4 | Email duplicado: `save()` rechaza con `code: 'P2002'` | Persistencia / error | `Error('The email already exists in the database')` |
| B5 | `save()` rechaza con error de conexión (mensaje del modelo) | Persistencia / error | Se re-lanza el error tal cual (no es P2002) |
| B6 | Fallo al guardar un hijo tras crear el candidato | Borde / error | Propaga el error |
| B7 | Orden de orquestación: validar → `Candidate.save()` → guardar hijos | Contrato | `validateCandidateData` se invoca antes de cualquier `save()` |
| B8 | Datos inválidos no llegan a persistencia | Integración interna | `Candidate.save()` no se llama; se lanza el error de validación |
| B9 | Los hijos NO se persisten vía nested-create del candidato | Contrato (gotcha) | El `candidateData` pasado a `Candidate.save()` no incluye `educations`/`workExperiences` anidados |

> Ambas familias quedan cubiertas con **más de un test cada una** (requisito obligatorio satisfecho).

---

## 2. User Story (plantilla común)

> **Plantilla común** — Título · Formato "Como… quiero… para…" · Descripción · Criterios de aceptación (Gherkin) · Definición de Terminado · Notas técnicas. Cumple INVEST: independiente, negociable, valiosa, estimable, pequeña y testeable.

### US-05 — Persistir un candidato válido y devolver su identificador

**Como** servicio de candidatos del sistema ATS
**quiero** guardar un candidato válido mediante `Candidate.save()` y obtener su `id`
**para** confirmar el alta en base de datos y poder asociar después sus entidades hijas.

**Descripción:**
Cubre el núcleo de la inserción: tras validar el payload, `addCandidate` orquesta `new Candidate(data).save()` contra Prisma y devuelve la entidad guardada con su `id`. Se prueba de forma **unitaria**, sustituyendo el modelo `Candidate` (que instancia su propio `PrismaClient`) con dobles `vi`, sin tocar la base de datos real. Es la US más representativa porque ejercita la orquestación `validate → save → guardar hijos` y fija el patrón de mocking que reutilizan el resto de historias de la familia B.

**Criterios de aceptación (Gherkin):**
```gherkin
Escenario: Candidato válido se persiste y devuelve id
  Given un payload de candidato válido sin colecciones hijas
  When se ejecuta addCandidate
  Then Candidate.save() se invoca exactamente una vez
  And el resultado es la entidad guardada con un id asignado

Escenario: La validación precede a la persistencia
  Given un payload de candidato válido
  When se ejecuta addCandidate
  Then validateCandidateData se ejecuta antes de invocar Candidate.save()

Escenario: Datos inválidos no llegan a persistencia
  Given un payload con email mal formado
  When se ejecuta addCandidate
  Then se lanza un error de validación
  And Candidate.save() no se invoca
```

**Definición de Terminado (DoD):**
- Tests B1, B7 y B8 implementados y en verde con Vitest (`vi`).
- Modelo `Candidate` mockeado con `vi.mock`; `save()` resuelve con la entidad enriquecida con `id`; sin acceso a BD real.
- Tipado sin `any` en fixtures y dobles (tipo `CandidateInput` propio).
- `pnpm test` ejecuta la suite con Vitest (sin configuración de Jest).
- Cobertura de líneas ≥ 80 % en `application/services/candidateService.ts`.

**Notas técnicas:**
- `addCandidate` está en `application/services/candidateService.ts`; importa `Candidate` de `domain/models/Candidate`. Mockear ese módulo con `vi.mock` y `vi.hoisted` para evitar problemas de hoisting.
- Verificar el orden con `vi.spyOn(validatorModule, 'validateCandidateData')` y aserciones `toHaveBeenCalledWith` / `not.toHaveBeenCalled`.
- La unidad bajo prueba es el servicio, no la ruta Express ni `req.prisma`.
- Recordar el gotcha (B9): los hijos se persisten por bucle por-hijo, no por el nested-create de `Candidate.save()`.

---

## 3. Backlog priorizado

**Metodología: MoSCoW + desempate por matriz Valor/Esfuerzo.**
Justificación: suite de testing acotada donde lo crítico es cubrir **ambas familias obligatorias** y los **caminos de error de mayor riesgo** primero. MoSCoW comunica la obligatoriedad al planning de forma directa; Valor/Esfuerzo desempata dentro de cada cubo. Las US del backlog comparten la plantilla de la sección 2 (aquí se detalla la representativa, US-05).

| ID | User Story | Prioridad | Metodología / Justificación |
|----|-----------|-----------|------------------------------|
| US-01 | Validar datos válidos del formulario | **Must** | Familia A obligatoria; el happy-path habilita el resto. Valor alto / esfuerzo bajo. |
| US-05 | Persistir candidato válido y devolver id | **Must** | Familia B obligatoria; núcleo de la feature. Valor alto / esfuerzo medio. |
| US-02 | Rechazar datos faltantes / obligatorios ausentes | **Must** | Riesgo directo de datos corruptos; barato. Valor alto / esfuerzo bajo. |
| US-07 | Mapear email duplicado (P2002) → mensaje de negocio | **Must** | Regla de unicidad real (`email` único) → HTTP 400; alto riesgo de negocio. |
| US-03 | Rechazar formatos inválidos (email / phone español) | **Should** | Regla de dominio española; valor alto, no bloquea persistencia. |
| US-08 | Propagar fallo de persistencia (conexión / hijo) | **Should** | Robustez ante errores de infraestructura; esfuerzo medio. |
| US-06 | Persistir colecciones hijas (educations / experiences / cv) | **Should** | Completa el perfil; depende de US-05. Valor medio-alto. |
| US-04 | Longitudes máximas + modo edición (`data.id`) | **Could** | Casos borde; valor medio, fuera del flujo crítico de inserción. |

**Orden de sprint resultante:** US-01 → US-05 → US-02 → US-07 → US-03 → US-08 → US-06 → US-04.
Los cuatro *Must* cierran las dos familias obligatorias más el error de mayor impacto de negocio (duplicado). Los *Should* añaden robustez; el único *Could* son bordes de bajo riesgo.

---

## 4. Experimentación de prompts

Para generar el backlog a partir de la documentación previa se probaron 3 prompts de creciente especificidad.

### Prompt 1 — Genérico (zero-shot, sin rol ni formato)

> **Texto literal:**
> "A partir del PROJECT_OVERVIEW.md, dame un backlog de user stories para testear la inserción de candidatos."

**Resultado:** Lista de 4–5 historias genéricas tipo "Como usuario quiero añadir un candidato". Mezcló features de producto con tests, no distinguió las dos familias (validación vs. persistencia), no priorizó y propuso **Jest** (ignoró Vitest). Inservible sin reescritura.

### Prompt 2 — Con rol + restricciones de stack

> **Texto literal:**
> "Actúa como Product Manager senior en sistemas ATS. Usando PROJECT_OVERVIEW.md, genera un backlog de user stories SOLO para la suite de tests unitarios de 'insertar candidato'. Stack obligatorio: Vitest (API tipo Jest, dobles con `vi`), Node.js + TypeScript. Cubre dos familias: (1) validación del formulario y (2) persistencia en BD. No inventes campos que no estén en el contexto."

**Resultado:** Mucho mejor: 6–7 historias separadas correctamente en las dos familias, respetó Vitest/`vi`, no inventó endpoints. Pero las US no traían Gherkin ni DoD, y la priorización fue un "alta/media/baja" sin metodología explícita ni justificación.

### Prompt 3 — Rol + restricciones + lectura del código + formato + few-shot

> **Texto literal:**
> "Actúa como Product Manager senior + Business Analyst en ATS, junto a un Tech Lead de testing Node.js/TypeScript. Antes de redactar, LEE el backend real: `schema.prisma`, `validator.ts`, `candidateService.ts` y `domain/models/Candidate.ts`, y basa cada regla en el código (cita archivo/línea). Objetivo: backlog de user stories para una suite de tests unitarios de 'insertar candidato en BD'.
> Restricciones: stack Vitest con API compatible Jest, dobles con `vi` (nunca `jest`); NO inventar campos ni mensajes de error: usar los literales del código; lo que no esté en el código, declararlo como SUPUESTO explícito; cubrir obligatoriamente 2 familias (validación de formulario / persistencia) con ≥1 test cada una.
> Todas las US deben seguir EXACTAMENTE esta plantilla: [Título · 'Como/quiero/para' · Descripción · Criterios de aceptación Gherkin Given/When/Then · Definición de Terminado · Notas técnicas].
> Entrega además un backlog en tabla (ID | US | Prioridad | Justificación) priorizado con MoSCoW y desempate Valor/Esfuerzo, explicando el orden.
> Ejemplo de una US bien formada: [US-05 con su Gherkin completo]."

**Resultado:** Salida directamente utilizable y **fiel al código**: historias homogéneas con la misma plantilla, Gherkin + DoD completos, mensajes de error literales (`'The email already exists in the database'`, `'Invalid name'`, etc.), supuestos mínimos declarados, backlog en tabla con MoSCoW justificado. Detectó incluso gotchas reales (nested-create muerto, modo edición). Apenas requirió edición.

### Comparación

| Criterio | Prompt 1 | Prompt 2 | Prompt 3 |
|----------|:--------:|:--------:|:--------:|
| Separa las 2 familias | ❌ | ✅ | ✅ |
| Respeta Vitest/`vi` | ❌ | ✅ | ✅ |
| Plantilla única consistente | ❌ | ⚠️ parcial | ✅ |
| Gherkin + DoD | ❌ | ❌ | ✅ |
| Priorización con metodología | ❌ | ⚠️ sin método | ✅ |
| Fidelidad al código (mensajes/campos reales) | ❌ | ⚠️ inventa | ✅ cita fuente |
| Reedición necesaria | Alta | Media | Mínima |

### Prompt ganador y conclusiones

**Ganador: Prompt 3.** Fue el más efectivo por la **combinación acumulativa de cinco técnicas**, no por una sola:

1. **Definición de rol dual** (PM/BA + Tech Lead): fijó el registro y el nivel técnico de las notas.
2. **Instrucción de lectura del código con cita de fuente:** la técnica de mayor impacto en fidelidad — eliminó campos y mensajes inventados al obligar a basarse en `schema.prisma`/`validator.ts`.
3. **Restricciones explícitas y negativas** ("nunca `jest`", "usar mensajes literales", "lo que falte → SUPUESTO"): cerró las alucinaciones recurrentes del Prompt 1.
4. **Formato de salida pautado** (plantilla literal + tabla + metodología nombrada): garantizó homogeneidad INVEST y priorización justificada.
5. **Few-shot con una US de ejemplo:** evitó la deriva de plantilla entre historias.

Resumen: el salto 1→2 lo dio **rol + restricciones de stack**; el salto 2→3 (calidad y fidelidad final) lo dieron la **lectura del código con cita de fuente + few-shot de plantilla**.

---

## 5. Ticket de trabajo de la User Story elegida (US-05)

*US-05 es la más representativa: corazón de la feature (familia B obligatoria), ejercita la orquestación `validate → save → hijos` y sienta el patrón de mocking de Prisma reutilizado por US-06/07/08.*

### TCK-01 — Configurar Vitest + TypeScript en el backend
- **Archivos/módulos:** `backend/vitest.config.ts`; `backend/package.json` (`"test": "vitest run"`); `backend/tsconfig.json` (`esModuleInterop`).
- **Enfoque:** Añadir `vitest` + `@vitest/coverage-v8` como devDependencies; `environment: 'node'`, `globals: true` para usar `describe/it/expect` sin import.
- **Mocks/fixtures:** N/A.
- **Verificación:** `pnpm test` arranca y descubre `*.test.ts` en `src/test/`.

### TCK-02 — Fixtures y tipos de candidato (sin `any`)
- **Archivos/módulos:** `backend/src/test/fixtures/candidate.fixtures.ts`.
- **Enfoque:** Tipos que reflejan el esquema verificado y builder con overrides.
- **Mocks/fixtures:** Fixture base válido (sin hijos), variante con hijos y variante con `id` (modo edición).
- **Verificación:** Compila sin `any`. Ejemplo:
```ts
export interface EducationInput {
  institution: string;
  title: string;
  startDate: string; // 'YYYY-MM-DD'
  endDate?: string;
}

export interface CvInput {
  filePath: string;
  fileType: string;
}

export interface CandidateInput {
  id?: number;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  address?: string;
  educations?: EducationInput[];
  cv?: CvInput;
}

export const makeValidCandidate = (
  overrides: Partial<CandidateInput> = {},
): CandidateInput => ({
  firstName: 'José',
  lastName: 'García',
  email: 'jose.garcia@example.com',
  phone: '612345678',
  ...overrides,
});
```

### TCK-03 — Mock del modelo `Candidate` (Active Record) con `vi`
- **Archivos/módulos:** `backend/src/test/candidateService.persist.test.ts`; mockea `domain/models/Candidate`.
- **Enfoque:** `vi.mock('../domain/models/Candidate')` + `vi.hoisted` para que `save()` (`saveMock`) esté disponible en la factoría sin problemas de hoisting; `save` resuelve con la entidad y un `id`.
- **Mocks/fixtures:**
```ts
import { vi } from 'vitest';

const { saveMock } = vi.hoisted(() => ({
  saveMock: vi.fn<[], Promise<{ id: number }>>(),
}));

vi.mock('../domain/models/Candidate', () => ({
  Candidate: vi.fn(() => ({
    education: [],
    workExperience: [],
    resumes: [],
    save: saveMock,
  })),
}));
```
- **Verificación:** El test no abre conexión real; `saveMock` controlado. (Mockear también `Education`/`WorkExperience`/`Resume` para los tests B2/B3.)

### TCK-04 — Test B1: persistir candidato válido y devolver la entidad
- **Archivos/módulos:** mismo archivo de test; SUT `application/services/candidateService.addCandidate`.
- **Enfoque:** Arrange fixture válido → Act `addCandidate` → Assert `save` llamado 1 vez y retorno con `id`.
- **Verificación:**
```ts
import { beforeEach, expect, it } from 'vitest';
import { addCandidate } from '../application/services/candidateService';
import { makeValidCandidate } from './fixtures/candidate.fixtures';

beforeEach(() => {
  saveMock.mockReset().mockResolvedValue({ id: 1 });
});

it('persiste un candidato válido y devuelve la entidad con id', async () => {
  const result = await addCandidate(makeValidCandidate());
  expect(saveMock).toHaveBeenCalledTimes(1);
  expect(result).toEqual(expect.objectContaining({ id: 1 }));
});
```

### TCK-05 — Test B7/B8: orden validate→save y no-persistencia si falla validación
- **Archivos/módulos:** mismo archivo; spy sobre `validateCandidateData`.
- **Enfoque:** Con `vi.spyOn(validatorModule, 'validateCandidateData')` verificar invocación **antes** de `save`; con payload inválido (`email` malo), `save` **no** se llama.
- **Verificación:**
```ts
it('no persiste cuando la validación falla', async () => {
  const invalid = makeValidCandidate({ email: 'malo' });
  await expect(addCandidate(invalid)).rejects.toThrow();
  expect(saveMock).not.toHaveBeenCalled();
});
```

### TCK-06 — Test B4: email duplicado mapeado al mensaje real (P2002)
- **Archivos/módulos:** mismo archivo de test.
- **Enfoque:** `saveMock` rechaza con un error que lleva `code: 'P2002'`; el servicio debe traducirlo al literal del código.
- **Verificación:**
```ts
it('traduce P2002 al mensaje de email duplicado', async () => {
  const p2002 = Object.assign(new Error('Unique constraint'), { code: 'P2002' });
  saveMock.mockRejectedValueOnce(p2002);
  await expect(addCandidate(makeValidCandidate()))
    .rejects.toThrow('The email already exists in the database');
});
```

### TCK-07 — Cobertura y CI
- **Archivos/módulos:** `vitest.config.ts` (coverage thresholds); pipeline CI.
- **Enfoque:** Habilitar cobertura v8; umbral líneas ≥ 80 % en `application/`.
- **Verificación:** `pnpm test --coverage` no cae bajo umbral.

---

## 6. Estimación de esfuerzo (Extra)

**Metodología: Story Points con secuencia Fibonacci (1, 2, 3, 5, 8) vía Planning Poker.**
**Unidad elegida: Story Points (no horas).** Razón: en TDD el esfuerzo lo domina la **complejidad/incertidumbre del mocking y de los casos**, no el tiempo de tecleo; los SP abstraen las diferencias de velocidad entre personas y capturan mejor el riesgo (p. ej. mockear el modelo Active Record con su `PrismaClient` propio sin `any`).

| Ticket | Descripción | Complejidad | Estimación (SP) |
|--------|-------------|-------------|:---------------:|
| TCK-01 | Setup Vitest + TS | Baja, mecánica con riesgo de config TS | **2** |
| TCK-02 | Fixtures + tipos sin `any` | Baja | **2** |
| TCK-03 | Mock de modelo Active Record con `vi` + `vi.hoisted` | Media — patrón base reutilizable, núcleo técnico | **5** |
| TCK-04 | Test B1 happy-path | Baja, depende de TCK-03 | **2** |
| TCK-05 | Test orden validate→save + no-persistencia | Media — spies y aserciones de no-llamada | **3** |
| TCK-06 | Test B4 P2002 → mensaje real | Baja-media — simular error tipado de Prisma | **2** |
| TCK-07 | Cobertura + CI | Baja-media | **3** |
| | **Total US-05** | | **19 SP** |

**Lectura para planning:** TCK-03 (5 SP) es el ticket pivote — concentra el riesgo de aislar el `PrismaClient` propio de cada modelo Active Record; conviene abordarlo primero porque desbloquea TCK-04/05/06 y el patrón se reutiliza en US-06/07/08. Con una velocidad de ~20 SP/sprint, US-05 cabe en un sprint dejando margen para arrancar las *Should*.
