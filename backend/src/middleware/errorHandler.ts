import { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode: number, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

// Centralised error handler — catches everything thrown/passed via next(err)
export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const isOperational = err instanceof AppError ? err.isOperational : false;

  // Log non-operational errors with full stack
  if (!isOperational) {
    logger.error(`💥 Unhandled error on ${req.method} ${req.path}:`, err);
  } else {
    logger.warn(`⚠️  Operational error on ${req.method} ${req.path}: ${err.message}`);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      message: isOperational ? err.message : 'Internal server error',
      ...(process.env.NODE_ENV === 'development' && {
        stack: err.stack,
        path: req.path,
        method: req.method,
      }),
    },
  });
}
