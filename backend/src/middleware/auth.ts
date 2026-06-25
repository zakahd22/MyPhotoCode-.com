//middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload, UserRole, ROLE_LEVEL } from '../utils/jwt';
import { AppError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

// ─── Verifica el JWT en el header Authorization ────────────────────────────────
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError('No se proporcionó token de autenticación', 401));
  }

  try {
    req.user = verifyAccessToken(authHeader.slice(7));
    next();
  } catch {
    next(new AppError('Token inválido o expirado', 401));
  }
}

// ─── Solo permite roles específicos ───────────────────────────────────────────
// Uso: authorize('super', 'manufacturer')
export function authorize(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(new AppError('No autenticado', 401));
    if (!roles.includes(req.user.role)) {
      return next(new AppError('No tienes permisos para esta acción', 403));
    }
    next();
  };
}

// ─── Permite roles hasta cierto nivel (inclusive) ─────────────────────────────
// Uso: authorizeLevel(3) → permite super, manufacturer, distributor
export function authorizeLevel(maxLevel: number) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(new AppError('No autenticado', 401));
    const userLevel = ROLE_LEVEL[req.user.role];
    if (userLevel > maxLevel) {
      return next(new AppError('No tienes permisos para esta acción', 403));
    }
    next();
  };
}