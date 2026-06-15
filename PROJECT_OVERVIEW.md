# PROJECT_OVERVIEW

> Documento de overview generado a partir del estado actual del código. Describe la estructura y el funcionamiento tal como están hoy, sin proponer cambios.

## 1. Resumen

Sistema de seguimiento de talento (LTI Talent Tracking System) organizado como monorepo de dos paquetes: un **backend** Express + TypeScript con Prisma sobre PostgreSQL, y un **frontend** SPA en React (Create React App). El foco actual del repo es la inserción de candidatos.

## 2. Stack

| Capa | Tecnología | Versión |
|------|-----------|---------|
| Lenguaje | TypeScript | 4.9.5 |
| Backend framework | Express | 4.19.2 |
| ORM / DB client | Prisma / @prisma/client | 5.13.0 |
| Base de datos | PostgreSQL | (provider `postgresql`; versión No determinada) |
| Uploads | multer | 2.1.1 |
| API docs | swagger-jsdoc / swagger-ui-express | 6.2.8 / 5.0.0 |
| Dev server backend | ts-node-dev | 1.1.6 |
| Test backend | Jest / ts-jest | 29.7.0 / 29.2.5 |
| Frontend framework | React / React-DOM | 18.3.1 |
| Build/scripts frontend | react-scripts (CRA) | 5.0.1 |
| Routing frontend | react-router-dom | 6.23.1 |
| UI frontend | bootstrap / react-bootstrap | 5.3.3 / 2.10.2 |
| Gestor de paquetes | pnpm (campo `packageManager` raíz) | 11.1.2 |
| Versión de Node | No declarada (sin `engines` ni `.nvmrc`) | No determinado |

## 3. Estructura de carpetas

```
backend/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
└── src/
    ├── index.ts                  # entrypoint
    ├── routes/
    │   └── candidateRoutes.ts
    ├── presentation/controllers/
    │   └── candidateController.ts
    ├── application/
    │   ├── validator.ts
    │   └── services/
    │       ├── candidateService.ts
    │       └── fileUploadService.ts
    ├── domain/models/
    │   ├── Candidate.ts
    │   ├── Education.ts
    │   ├── WorkExperience.ts
    │   └── Resume.ts
    └── test/

frontend/
├── public/
└── src/
    ├── index.tsx                 # entrypoint
    ├── App.js                    # router de la app (App.tsx es la plantilla CRA por defecto)
    ├── components/
    │   ├── AddCandidateForm.js
    │   ├── FileUploader.js
    │   └── RecruiterDashboard.js
    ├── services/
    │   └── candidateService.js
    └── assets/
```

> Nota: el repo también contiene `backend/openspec/` y carpetas `.claude/` (herramientas/automatización), fuera del flujo de aplicación.

## 4. Cómo levantar el proyecto

Gestor de paquetes: **pnpm** (según `packageManager` en el `package.json` raíz). Instalación: `pnpm install` en cada paquete.

**Backend** (desde `backend/`):

| Script | Comando |
|--------|---------|
| `dev` | `ts-node-dev --respawn --transpile-only src/index.ts` |
| `build` | `tsc` |
| `start` | `node dist/index.js` |
| `start:prod` | `pnpm build && pnpm start` |
| `test` | `jest` |
| `prisma:generate` | `npx prisma generate` |
| `prisma:init` | `npx prisma init` |

Servidor backend en `http://localhost:3010` (puerto fijado en `index.ts`).

**Frontend** (desde `frontend/`):

| Script | Comando |
|--------|---------|
| `start` | `react-scripts start` |
| `build` | `react-scripts build` |
| `test` | `jest --config jest.config.js` |
| `eject` | `react-scripts eject` |

Servidor frontend en `http://localhost:3000` (CRA por defecto).

> El `test` del frontend referencia `jest.config.js`; ese archivo no se localizó en `frontend/` (No determinado si está presente).

## 5. Backend

- **Entrypoint:** `src/index.ts`. Configura `express.json()`, un middleware que adjunta un `PrismaClient` compartido a `req.prisma`, CORS restringido a `http://localhost:3000`, las rutas, un logger de peticiones y un manejador de errores 500. Escucha en el puerto **3010**.
- **Capas:** `routes/` (define endpoints) → `presentation/controllers/` (`candidateController` re-exporta/usa el servicio) → `application/services/` (lógica de negocio: `candidateService`, `fileUploadService`) + `application/validator.ts` (validaciones) → `domain/models/` (modelos Prisma estilo Active Record con `save()`).

**Endpoints (tal como aparecen en el código):**

| Método | Path | Definido en | Descripción |
|--------|------|-------------|-------------|
| GET | `/` | `index.ts` | Responde `"Hola LTI!"` (health/saludo) |
| POST | `/upload` | `index.ts` → `fileUploadService.uploadFile` | Subida de archivo (CV) |
| POST | `/candidates` | `routes/candidateRoutes.ts` → `addCandidate` | Crea un candidato; responde 201, 400 ante `Error`, 500 ante error inesperado |

## 6. Frontend

- **Entrypoint:** `src/index.tsx` — monta `<App />` con `ReactDOM.createRoot` dentro de `React.StrictMode`.
- **Framework UI:** React 18 + React-Bootstrap (Bootstrap CSS importado en `App.js`).
- **Router:** `App.js` usa `BrowserRouter` (`react-router-dom`) con estas rutas:

| Ruta | Componente |
|------|-----------|
| `/` | `RecruiterDashboard` |
| `/add-candidate` | `AddCandidateForm` |

- Otros componentes: `FileUploader.js`; llamadas a la API en `services/candidateService.js`. El frontend consume el backend en `localhost:3010`.

> `App.tsx` contiene la plantilla por defecto de CRA y no es el componente raíz en uso (lo es `App.js`).

## 7. Variables de entorno

Detectadas en `.env` (raíz) y en `prisma/schema.prisma` (`url = env("DATABASE_URL")`). Sin valores:

| Variable | Usada en |
|----------|----------|
| `DATABASE_URL` | Prisma datasource (`schema.prisma`) |
| `DB_NAME` | `.env` (configuración PostgreSQL / docker-compose) |
| `DB_USER` | `.env` |
| `DB_PASSWORD` | `.env` |
| `DB_PORT` | `.env` |

> No se hallaron referencias directas `process.env.*` en el código fuente de `backend/src` ni `frontend/src`; las variables se consumen vía `dotenv` y la función `env()` de Prisma.

## 8. Pendientes / No determinado

- **Versión de Node:** no declarada (sin `engines` en `package.json` ni `.nvmrc`).
- **Lockfile:** no se localizaron lockfiles en la raíz durante la exploración; el gestor se infiere del campo `packageManager` (pnpm). El estado de git lista `pnpm-lock.yaml` y `pnpm-workspace.yaml` dentro de `backend/` y `frontend/`.
- **`frontend/jest.config.js`:** referenciado por el script `test` pero no localizado en `frontend/`.
- **Configuración de Jest en backend:** no se localizó `jest.config` (`test` invoca `jest` directamente).
- **Versión de PostgreSQL:** no determinable desde el código (solo el provider `postgresql`).
- **`.env.example`:** no localizado; las variables se tomaron de `.env` y de `schema.prisma`.
- **Swagger:** dependencias `swagger-*` declaradas en el backend, pero no se verificó dónde se montan en el código durante esta exploración.
