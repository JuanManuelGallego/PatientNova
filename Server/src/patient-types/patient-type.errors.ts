import { ApiError } from '../utils/errors/errors.js';

export class PatientTypeNotFoundError extends ApiError {
  constructor() {
    super('Patient type not found', 404);
  }
}

export class PatientTypeNameConflictError extends ApiError {
  constructor() {
    super('Ya existe un tipo de paciente con ese nombre', 409);
  }
}

export class PatientTypeIsDefaultError extends ApiError {
  constructor() {
    super('No puedes eliminar el tipo de paciente predeterminado. Elige otro como predeterminado primero.', 409);
  }
}

export class PatientTypeInUseError extends ApiError {
  constructor(public readonly patientCount: number) {
    super(
      patientCount === 1
        ? 'Este tipo de paciente lo usa 1 paciente (incluidos los eliminados). Cámbialo de tipo antes de eliminarlo.'
        : `Este tipo de paciente lo usan ${patientCount} pacientes (incluidos los eliminados). Cámbialos de tipo antes de eliminarlo.`,
      409,
      undefined,
      { params: { count: patientCount } },
    );
  }
}

export type TemplateProblem =
  | { reason: 'SECTION_TITLE_TOO_LONG' | 'FIELD_LABEL_TOO_LONG' | 'TOO_MANY_FIELDS'; max: number }
  | { reason: 'NEW_FIELD_REMOVED' | 'UNKNOWN_FIELD' | 'DUPLICATE_FIELD' | 'KIND_CHANGED' | 'REMOVED_FIELD_RESTORED' | 'TEMPLATE_CHANGED' };

const TEMPLATE_PROBLEM_TEXT: Record<TemplateProblem[ 'reason' ], (max: number) => string> = {
  SECTION_TITLE_TOO_LONG: (max) => `cada sección necesita un título de hasta ${max} caracteres`,
  FIELD_LABEL_TOO_LONG: (max) => `cada campo necesita un nombre de hasta ${max} caracteres`,
  TOO_MANY_FIELDS: (max) => `admite hasta ${max} campos, contando los eliminados`,
  NEW_FIELD_REMOVED: () => 'un campo nuevo no puede llegar eliminado',
  UNKNOWN_FIELD: () => 'un campo no existe en la plantilla',
  DUPLICATE_FIELD: () => 'un campo aparece dos veces',
  KIND_CHANGED: () => 'no se puede cambiar el tipo de un campo',
  REMOVED_FIELD_RESTORED: () => 'no se puede restaurar un campo eliminado',
  TEMPLATE_CHANGED: () => 'cambió mientras la editabas. Recarga la página para ver la versión actual',
};

/** `path` points into the `template` of the request body, so the editor can show the error on that input. */
export class RecordTemplateInvalidError extends ApiError {
  constructor(problem: TemplateProblem, path?: (string | number)[]) {
    const max = 'max' in problem ? problem.max : 0;
    super(
      `La plantilla no es válida: ${TEMPLATE_PROBLEM_TEXT[ problem.reason ](max)}`,
      400,
      path && [ 'template', ...path ],
      { params: { ...problem } },
    );
  }
}

export class ConsentVersionNotFoundError extends ApiError {
  constructor() {
    super('Document not found', 404);
  }
}

export class ConsentVersionNotPdfError extends ApiError {
  constructor() {
    super('El formulario de consentimiento debe ser un archivo PDF', 400);
  }
}

export class ConsentVersionTooLargeError extends ApiError {
  constructor(maxMb: number) {
    super(`El formulario de consentimiento debe pesar menos de ${maxMb} MB`, 413, undefined, { params: { maxMb } });
  }
}
