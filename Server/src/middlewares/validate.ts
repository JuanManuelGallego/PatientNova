import { z } from 'zod';
import { loggedPath } from '../utils/api/request-context.js';
import type { Request, Response, NextFunction } from 'express';
import { apiError } from '../utils/api/api-utils.js';
import { logger } from '../utils/api/logger.js';

import type { ParamsDictionary } from 'express-serve-static-core';
import type { ParsedQs } from 'qs';

type Target = 'body' | 'query' | 'params';

function makeValidator<T extends z.ZodTypeAny>(
  schema: T,
  target: Target,
  req: Request<ParamsDictionary, unknown, unknown, ParsedQs>,
  res: Response,
  next: NextFunction
) {
  const result = schema.safeParse(req[ target ]);

  if (!result.success) {
    const errors = result.error.issues.map(
      (e) => `${e.path.join('.') || target}: ${e.message}`
    );
    logger.debug({ method: req.method, url: loggedPath(req), target, errors: errors.join('; ') }, 'VALIDATION FAILED');
    apiError(res, errors.join('; '), 400, { code: 'VALIDATION_FAILED' });
    return;
  }

  logger.debug({ method: req.method, url: loggedPath(req), target }, 'VALIDATION OK');

  // Write coerced/defaulted values back onto the request
  Object.defineProperty(req, target, {
    value: result.data,
    writable: true,
    configurable: true,
  });
  next();
}

export const validateBody = <T extends z.ZodTypeAny>(schema: T) =>
  (req: Request<ParamsDictionary, unknown, z.infer<T>, ParsedQs>, res: Response, next: NextFunction): void =>
    makeValidator(schema, 'body', req, res, next);

export const validateQuery = <T extends z.ZodTypeAny>(schema: T) =>
  (req: Request<ParamsDictionary, unknown, unknown, z.infer<T> & ParsedQs>, res: Response, next: NextFunction): void =>
    makeValidator(schema, 'query', req, res, next);

export const validateParams = <T extends z.ZodTypeAny>(schema: T) =>
  (req: Request<z.infer<T> & ParamsDictionary, unknown, unknown, ParsedQs>, res: Response, next: NextFunction): void =>
    makeValidator(schema, 'params', req, res, next);
