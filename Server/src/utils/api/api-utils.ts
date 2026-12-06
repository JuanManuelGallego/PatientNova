import { type Response } from 'express';

import { ApiError, type ErrorParams } from '../errors/errors.js';
import { AppointmentOverlapError } from '../../appointments/appointment.errors.js';
import { isAppointmentOverlapViolation } from '../errors/prisma-errors.js';
import { logger } from './logger.js';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  /** Stable machine-readable id of the error; clients word the message from it, never from `error`. */
  code?: string;
  params?: ErrorParams;
  /** Where in the request body the error is, for a form to show it on that input. */
  path?: (string | number)[];
  requestId?: string;
  timestamp: string;
}

export function handleError(res: Response, err: unknown) {
  if (err instanceof ApiError) return apiErrorFrom(res, err);
  if (isAppointmentOverlapViolation(err)) return apiErrorFrom(res, new AppointmentOverlapError());
  // Never echo internal error text to clients, in any environment.
  logger.error({ err, requestId: res.locals?.requestId }, 'Unhandled route error');
  return apiError(res, 'Internal server error', 500);
}

export function ok<T>(res: Response, data: T, status = 200) {
  res.status(status).json(apiSuccessResponse(data));
}

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'UNPROCESSABLE',
  423: 'LOCKED',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL',
  502: 'BAD_GATEWAY',
  503: 'UNAVAILABLE',
};

export const statusErrorCode = (status: number): string => STATUS_CODES[ status ] ?? (status >= 500 ? 'INTERNAL' : 'BAD_REQUEST');

interface ErrorDetails {
  code?: string;
  params?: ErrorParams | undefined;
  path?: (string | number)[] | undefined;
}

export function apiError(res: Response, message: string, status = 400, details: ErrorDetails = {}) {
  res.status(status).json(apiErrorResponse(message, status, res.locals?.requestId, details));
}

export function apiErrorFrom(res: Response, err: ApiError) {
  apiError(res, err.message, err.errorCode, { code: err.code, params: err.params, path: err.path });
}

export function apiErrorResponse(error: string, status: number, requestId?: string, details: ErrorDetails = {}): ApiResponse {
  const { code = statusErrorCode(status), params, path } = details;
  return {
    success: false,
    error,
    code,
    ...(params && { params }),
    ...(path && { path }),
    ...(requestId && { requestId }),
    timestamp: new Date().toISOString(),
  };
}

export function apiSuccessResponse<T>(data: T): ApiResponse {
  return { success: true, data, timestamp: new Date().toISOString() };
}