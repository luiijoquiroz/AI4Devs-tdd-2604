# Spec: candidate-insert

## Purpose

Defines the behaviour of the candidate-insertion flow: validation, persistence of the candidate and its child collections, error mapping, and acceptance of Spanish-character names.

---

## Requirements

### Requirement: Validar datos del candidato antes de persistir

El sistema SHALL validar los datos del candidato mediante `validateCandidateData` antes de cualquier operación de escritura en base de datos. Si la validación falla, SHALL lanzar un `Error` con el mensaje correspondiente y NO SHALL invocar `Candidate.save()`.

#### Scenario: Payload completo y válido no lanza error de validación

- **WHEN** se invoca `addCandidate` con firstName, lastName y email válidos (sin colecciones hijas)
- **THEN** la validación no lanza ningún error
- **AND** la ejecución continúa hacia la persistencia

#### Scenario: Email mal formado provoca error de validación

- **WHEN** se invoca `addCandidate` con `email: 'mail-invalido'`
- **THEN** se lanza `Error('Invalid email')`
- **AND** `Candidate.save()` no se invoca en ningún momento

#### Scenario: firstName ausente provoca error de validación

- **WHEN** se invoca `addCandidate` sin `firstName` (campo undefined o vacío)
- **THEN** se lanza `Error('Invalid name')`
- **AND** `Candidate.save()` no se invoca

#### Scenario: Teléfono con formato no español provoca error

- **WHEN** se invoca `addCandidate` con `phone: '12345678'` (no empieza por 6, 7 o 9)
- **THEN** se lanza `Error('Invalid phone')`

#### Scenario: Dirección de más de 100 caracteres provoca error

- **WHEN** se invoca `addCandidate` con `address` de longitud 101
- **THEN** se lanza `Error('Invalid address')`

#### Scenario: Campos opcionales ausentes son aceptados

- **WHEN** se invoca `addCandidate` sin `phone`, `address`, `educations` ni `cv`
- **THEN** la validación no lanza ningún error

#### Scenario: Modo edición omite validación

- **WHEN** se invoca `addCandidate` con `data.id` presente (cualquier número entero positivo)
- **THEN** `validateCandidateData` retorna sin lanzar error aunque falten campos obligatorios

#### Scenario: Education con startDate en formato inválido

- **WHEN** se invoca `addCandidate` con `educations[0].startDate: '14-06-2026'` (formato DD-MM-YYYY)
- **THEN** se lanza `Error('Invalid date')`

#### Scenario: WorkExperience con description de más de 200 caracteres

- **WHEN** se invoca `addCandidate` con `workExperiences[0].description` de longitud 201
- **THEN** se lanza `Error('Invalid description')`

#### Scenario: CV con filePath ausente provoca error

- **WHEN** se invoca `addCandidate` con `cv: { fileType: 'pdf' }` (sin `filePath`)
- **THEN** se lanza `Error('Invalid CV data')`

---

### Requirement: Persistir candidato válido y devolver entidad con id

El sistema SHALL persistir un candidato válido invocando `Candidate.save()` exactamente una vez y SHALL devolver la entidad guardada con el `id` asignado por la base de datos.

#### Scenario: Candidato válido sin hijos se persiste y devuelve id

- **WHEN** se invoca `addCandidate` con un payload válido sin colecciones hijas
- **THEN** `Candidate.save()` se invoca exactamente una vez
- **AND** el valor devuelto contiene la propiedad `id` con un entero positivo

#### Scenario: La validación precede a la persistencia

- **WHEN** se invoca `addCandidate` con un payload válido
- **THEN** `validateCandidateData` se invoca antes de que `Candidate.save()` sea llamado

---

### Requirement: Persistir colecciones hijas asociadas al candidato

El sistema SHALL persistir cada elemento de `educations`, `workExperiences` y `cv` mediante sus propios modelos Active Record (`Education.save()`, `WorkExperience.save()`, `Resume.save()`), fijando `candidateId` al id devuelto por `Candidate.save()`. Los hijos NO SHALL persistirse mediante nested-create dentro de `Candidate.save()`.

#### Scenario: Candidato con educations persiste cada educación por separado

- **WHEN** se invoca `addCandidate` con `educations` de 2 elementos válidos
- **THEN** `Education.save()` se invoca exactamente 2 veces
- **AND** cada invocación recibe `candidateId` igual al id devuelto por `Candidate.save()`

#### Scenario: Candidato con workExperiences persiste cada experiencia por separado

- **WHEN** se invoca `addCandidate` con `workExperiences` de 1 elemento válido
- **THEN** `WorkExperience.save()` se invoca exactamente una vez con `candidateId` correcto

#### Scenario: Candidato con cv no vacío persiste el resume

- **WHEN** se invoca `addCandidate` con `cv: { filePath: '/uploads/cv.pdf', fileType: 'pdf' }`
- **THEN** `Resume.save()` se invoca exactamente una vez con `candidateId` correcto

#### Scenario: El nested-create del candidato no incluye colecciones hijas

- **WHEN** se invoca `addCandidate` con educations y workExperiences en el payload
- **THEN** el objeto pasado al constructor de `Candidate` NO contiene propiedades anidadas de colecciones que `save()` envíe como nested-create a Prisma (los hijos llegan vacíos al modelo porque el servicio usa los nombres `educations`/`workExperiences` pero el constructor lee `education`/`workExperience`)

---

### Requirement: Mapear error de email duplicado al mensaje de negocio

El sistema SHALL interceptar el error Prisma con `code: 'P2002'` lanzado por `Candidate.save()` y SHALL traducirlo al error `Error('The email already exists in the database')`. Cualquier otro error SHALL re-lanzarse sin modificación.

#### Scenario: Email duplicado (P2002) se mapea al mensaje de negocio

- **WHEN** `Candidate.save()` rechaza con un error cuyo `code === 'P2002'`
- **THEN** `addCandidate` lanza `Error('The email already exists in the database')`

#### Scenario: Error de conexión a BD se re-lanza sin modificar

- **WHEN** `Candidate.save()` rechaza con un error genérico (no P2002)
- **THEN** `addCandidate` re-lanza ese mismo error sin envolverlo

#### Scenario: Fallo al guardar un hijo propaga el error

- **WHEN** `Candidate.save()` resuelve con id
- **AND** `Education.save()` rechaza con un error
- **THEN** `addCandidate` propaga ese error

---

### Requirement: Nombres con caracteres españoles son aceptados

El sistema SHALL aceptar `firstName` y `lastName` que contengan letras con tilde (á, é, í, ó, ú, Á, É, Í, Ó, Ú) y la letra ñ/Ñ, conforme a `NAME_REGEX`.

#### Scenario: Nombre con acentos y ñ válido

- **WHEN** se invoca `addCandidate` con `firstName: 'José'` y `lastName: 'Begoña'`
- **THEN** la validación no lanza ningún error
