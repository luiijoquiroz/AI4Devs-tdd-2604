import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as validatorModule from '../application/validator';
import { addCandidate } from '../application/services/candidateService';
import { Candidate } from '../domain/models/Candidate';
import { Education } from '../domain/models/Education';
import { Resume } from '../domain/models/Resume';

// --------------------------------------------------------------------------
// Tipos de fixtures (sin `any`)
// --------------------------------------------------------------------------
interface EducationInput {
  institution: string;
  title: string;
  startDate: string;
  endDate?: string;
}
interface WorkExperienceInput {
  company: string;
  position: string;
  description?: string;
  startDate: string;
  endDate?: string;
}
interface CvInput {
  filePath: string;
  fileType: string;
}
interface CandidateInput {
  id?: number;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  address?: string;
  educations?: EducationInput[];
  workExperiences?: WorkExperienceInput[];
  cv?: CvInput;
}

const makeValidCandidate = (overrides: Partial<CandidateInput> = {}): CandidateInput => ({
  firstName: 'José',
  lastName: 'García',
  email: 'jose.garcia@example.com',
  phone: '612345678',
  ...overrides,
});

// --------------------------------------------------------------------------
// Mocks Familia B — vi.hoisted para que estén disponibles en vi.mock()
// --------------------------------------------------------------------------
const { saveCandidateMock, saveEducationMock, saveWorkExperienceMock, saveResumeMock } =
  vi.hoisted(() => ({
    saveCandidateMock: vi.fn<() => Promise<{ id: number }>>(),
    saveEducationMock: vi.fn<() => Promise<void>>(),
    saveWorkExperienceMock: vi.fn<() => Promise<void>>(),
    saveResumeMock: vi.fn<() => Promise<void>>(),
  }));

vi.mock('../domain/models/Candidate', () => ({
  Candidate: vi.fn().mockImplementation(function (
    this: { education: unknown[]; workExperience: unknown[]; resumes: unknown[]; save: typeof saveCandidateMock }
  ) {
    this.education = [];
    this.workExperience = [];
    this.resumes = [];
    this.save = saveCandidateMock;
  }),
}));

vi.mock('../domain/models/Education', () => ({
  Education: vi.fn().mockImplementation(function (
    this: { save: typeof saveEducationMock; candidateId: number | undefined }
  ) {
    this.save = saveEducationMock;
    this.candidateId = undefined;
  }),
}));

vi.mock('../domain/models/WorkExperience', () => ({
  WorkExperience: vi.fn().mockImplementation(function (
    this: { save: typeof saveWorkExperienceMock; candidateId: number | undefined }
  ) {
    this.save = saveWorkExperienceMock;
    this.candidateId = undefined;
  }),
}));

vi.mock('../domain/models/Resume', () => ({
  Resume: vi.fn().mockImplementation(function (
    this: { save: typeof saveResumeMock; candidateId: number | undefined }
  ) {
    this.save = saveResumeMock;
    this.candidateId = undefined;
  }),
}));

// ==========================================================================
// FAMILIA A — Validación directa de validateCandidateData (validator.ts)
// ==========================================================================
describe('Familia A — validateCandidateData (validator.ts)', () => {
  const { validateCandidateData } = validatorModule;

  it('A1: no lanza error con payload completo y válido', () => {
    expect(() => validateCandidateData(makeValidCandidate())).not.toThrow();
  });

  it('A4: acepta firstName y lastName con acentos y ñ', () => {
    expect(() =>
      validateCandidateData(makeValidCandidate({ firstName: 'José', lastName: 'Begoña' }))
    ).not.toThrow();
  });

  it('A2: lanza Invalid name si firstName está vacío', () => {
    expect(() => validateCandidateData(makeValidCandidate({ firstName: '' }))).toThrow(
      'Invalid name'
    );
  });

  it('A2b: lanza Invalid name si lastName está vacío', () => {
    expect(() => validateCandidateData(makeValidCandidate({ lastName: '' }))).toThrow(
      'Invalid name'
    );
  });

  it('A5: lanza Invalid email con email sin arroba', () => {
    expect(() =>
      validateCandidateData(makeValidCandidate({ email: 'no-es-un-email' }))
    ).toThrow('Invalid email');
  });

  it('A5b: lanza Invalid email con email vacío', () => {
    expect(() => validateCandidateData(makeValidCandidate({ email: '' }))).toThrow('Invalid email');
  });

  it('A6: lanza Invalid phone si el teléfono no empieza por 6, 7 o 9', () => {
    expect(() => validateCandidateData(makeValidCandidate({ phone: '12345678' }))).toThrow(
      'Invalid phone'
    );
  });

  it('A6b: lanza Invalid phone si el teléfono tiene menos de 9 dígitos', () => {
    expect(() => validateCandidateData(makeValidCandidate({ phone: '600' }))).toThrow(
      'Invalid phone'
    );
  });

  it('A7: no lanza error si phone está ausente', () => {
    const { phone: _, ...withoutPhone } = makeValidCandidate();
    expect(() => validateCandidateData(withoutPhone)).not.toThrow();
  });

  it('A7b: no lanza error con phone válido español (612345678)', () => {
    expect(() => validateCandidateData(makeValidCandidate({ phone: '612345678' }))).not.toThrow();
  });

  it('A8: lanza Invalid address si address supera los 100 caracteres', () => {
    expect(() =>
      validateCandidateData(makeValidCandidate({ address: 'a'.repeat(101) }))
    ).toThrow('Invalid address');
  });

  it('A10: lanza Invalid date si startDate no tiene formato YYYY-MM-DD', () => {
    expect(() =>
      validateCandidateData(
        makeValidCandidate({
          educations: [{ institution: 'MIT', title: 'CS', startDate: '14-06-2026' }],
        })
      )
    ).toThrow('Invalid date');
  });

  it('A11: lanza Invalid description si description supera los 200 caracteres', () => {
    expect(() =>
      validateCandidateData(
        makeValidCandidate({
          workExperiences: [
            { company: 'Acme', position: 'Dev', description: 'd'.repeat(201), startDate: '2020-01-01' },
          ],
        })
      )
    ).toThrow('Invalid description');
  });

  it('A12: lanza Invalid CV data si cv no tiene filePath', () => {
    expect(() =>
      validateCandidateData(makeValidCandidate({ cv: { fileType: 'pdf' } as CvInput }))
    ).toThrow('Invalid CV data');
  });

  it('A13: omite toda validación si data.id está presente aunque falten campos', () => {
    expect(() =>
      validateCandidateData({ id: 1, firstName: '', lastName: '', email: '' })
    ).not.toThrow();
  });

  it('A14: no lanza error si phone, address, educations y cv están ausentes', () => {
    expect(() =>
      validateCandidateData({ firstName: 'Ana', lastName: 'López', email: 'ana@example.com' })
    ).not.toThrow();
  });
});

// ==========================================================================
// FAMILIA B — Persistencia via addCandidate (candidateService.ts)
// ==========================================================================
describe('Familia B — addCandidate (candidateService.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveCandidateMock.mockResolvedValue({ id: 1 });
    saveEducationMock.mockResolvedValue(undefined);
    saveWorkExperienceMock.mockResolvedValue(undefined);
    saveResumeMock.mockResolvedValue(undefined);
  });

  it('B1: persiste un candidato válido y devuelve la entidad con id', async () => {
    // Arrange
    const payload = makeValidCandidate();

    // Act
    const result = await addCandidate(payload);

    // Assert
    expect(saveCandidateMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual(expect.objectContaining({ id: 1 }));
  });

  it('B7: validateCandidateData se invoca antes de Candidate.save()', async () => {
    // Arrange
    const callOrder: string[] = [];
    const validateSpy = vi
      .spyOn(validatorModule, 'validateCandidateData')
      .mockImplementation(() => { callOrder.push('validate'); });
    saveCandidateMock.mockImplementation(async () => {
      callOrder.push('save');
      return { id: 1 };
    });

    // Act
    await addCandidate(makeValidCandidate());

    // Assert
    expect(callOrder).toEqual(['validate', 'save']);
    validateSpy.mockRestore();
  });

  it('B8: email inválido lanza error y Candidate.save() no se invoca', async () => {
    // Arrange
    const invalidPayload = makeValidCandidate({ email: 'no-es-email' });

    // Act & Assert
    await expect(addCandidate(invalidPayload)).rejects.toThrow();
    expect(saveCandidateMock).not.toHaveBeenCalled();
  });

  it('B4: email duplicado (P2002) se traduce al mensaje de negocio', async () => {
    // Arrange
    const p2002 = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    saveCandidateMock.mockRejectedValueOnce(p2002);

    // Act & Assert
    await expect(addCandidate(makeValidCandidate())).rejects.toThrow(
      'The email already exists in the database'
    );
  });

  it('B5: error genérico de persistencia se re-lanza sin modificar', async () => {
    // Arrange
    const dbError = new Error('Connection refused');
    saveCandidateMock.mockRejectedValueOnce(dbError);

    // Act & Assert
    await expect(addCandidate(makeValidCandidate())).rejects.toThrow('Connection refused');
  });

  it('B2: cada elemento de educations se persiste con Education.save() y candidateId correcto', async () => {
    // Arrange
    const payload = makeValidCandidate({
      educations: [
        { institution: 'MIT', title: 'CS', startDate: '2020-01-01' },
        { institution: 'UPM', title: 'Math', startDate: '2018-09-01' },
      ],
    });

    // Act
    await addCandidate(payload);

    // Assert
    expect(saveEducationMock).toHaveBeenCalledTimes(2);
    const instances = vi.mocked(Education).mock.instances as unknown as Array<{
      candidateId: number | undefined;
    }>;
    expect(instances[0].candidateId).toBe(1);
    expect(instances[1].candidateId).toBe(1);
  });

  it('B3: cv no vacío persiste Resume.save() con candidateId correcto', async () => {
    // Arrange
    const payload = makeValidCandidate({ cv: { filePath: '/uploads/cv.pdf', fileType: 'pdf' } });

    // Act
    await addCandidate(payload);

    // Assert
    expect(saveResumeMock).toHaveBeenCalledTimes(1);
    const resumeInstance = vi.mocked(Resume).mock.instances[0] as unknown as {
      candidateId: number | undefined;
    };
    expect(resumeInstance.candidateId).toBe(1);
  });

  it('B6: fallo en Education.save() propaga el error', async () => {
    // Arrange
    const payload = makeValidCandidate({
      educations: [{ institution: 'MIT', title: 'CS', startDate: '2020-01-01' }],
    });
    saveEducationMock.mockRejectedValueOnce(new Error('hijo falla'));

    // Act & Assert
    await expect(addCandidate(payload)).rejects.toThrow('hijo falla');
  });

  it('B9: el constructor de Candidate recibe educations (plural) no education (singular) — gotcha', async () => {
    // Arrange
    const payload = makeValidCandidate({
      educations: [{ institution: 'MIT', title: 'CS', startDate: '2020-01-01' }],
    });

    // Act
    await addCandidate(payload);

    // Assert: el servicio pasa candidateData con 'educations' (plural) al constructor,
    // el constructor lee 'education' (singular) → arrays vacíos → nested-create inactivo
    const constructorArg = vi.mocked(Candidate).mock.calls[0][0] as Record<string, unknown>;
    expect(constructorArg).toHaveProperty('educations');
    expect(constructorArg).not.toHaveProperty('education');
  });
});
