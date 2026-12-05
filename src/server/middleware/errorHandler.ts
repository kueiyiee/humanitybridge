import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      data: {
        issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      data: err.details ?? null,
    });
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  const errorCode = err && typeof err === 'object' && 'code' in err
    ? String((err as { code?: unknown }).code || '')
    : undefined;
  const cause = err instanceof Error && 'cause' in err
    ? (err as Error & { cause?: unknown }).cause
    : undefined;
  logger.error('Unhandled request error', {
    path: req.path,
    method: req.method,
    error: message,
    errorCode,
    cause: cause instanceof Error ? cause.message : cause,
  });

  return res.status(500).json({
    success: false,
    message: 'The request could not be completed. Please try again.',
    data: null,
  });
}
