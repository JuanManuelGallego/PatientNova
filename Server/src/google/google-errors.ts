import { ApiError } from '../utils/errors/errors.js';

export class GoogleOAuthError extends ApiError {
  constructor(message: string, code: string, statusCode: number = 500) {
    super(message, statusCode, undefined, { code });
    this.name = 'GoogleOAuthError';
  }
}
