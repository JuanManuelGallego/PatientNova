export type ErrorParams = Record<string, string | number>;

/** `PatientNotFoundError` → `PATIENT_NOT_FOUND`: renaming an error class renames the code clients map. */
export const errorCodeOf = (className: string): string =>
  className.replace(/Error$/, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();

export class ApiError extends Error {
  readonly code: string;
  readonly params: ErrorParams | undefined;

  constructor(
    message: string,
    public errorCode: number = 400,
    public path?: (string | number)[],
    options: { code?: string; params?: ErrorParams } = {},
  ) {
    super(message)
    this.name = this.constructor.name
    this.errorCode = errorCode
    this.code = options.code ?? errorCodeOf(this.constructor.name)
    this.params = options.params
  }
}

export class PatientNotFoundError extends ApiError {
  constructor(id: string) {
    super(`Patient with id "${id}" not found`, 404)
  }
}

export class LocationNotFoundError extends ApiError {
  constructor(id: string) {
    super(`Appointment location with id "${id}" not found`, 404)
  }
}

export class UserNotFoundError extends ApiError {
  constructor(id: string) {
    super(`User with id "${id}" not found`, 404)
  }
}

export class ReminderNotCancellableError extends ApiError {
  constructor(status: string) {
    super(`Cannot cancel a reminder with status "${status}"`, 409)
  }
}
