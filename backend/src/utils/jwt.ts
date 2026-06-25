import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

// ─── Los 6 roles reales del sistema ───────────────────────────────────────────
export type UserRole =
  | 'super'        // Nivel 1 — Acceso absoluto
  | 'manufacturer' // Nivel 2 — Técnico/Fabricante
  | 'distributor'  // Nivel 3 — Distribuidor
  | 'owner'        // Nivel 4 — Dueño de fotomatones
  | 'customer'     // Nivel 5 — Cliente corporativo/Eventos
  | 'consultant';  // Nivel 6 — Solo lectura

export interface TokenPayload {
  id: number;
  username: string;
  role: UserRole;
  rentalId?: number;
  distributorId?: number;
}

export function signAccessToken(payload: TokenPayload): string {
  const options: SignOptions = { expiresIn: 60 * 60 * 24 * 7 }; // 7 días en segundos
  return jwt.sign(payload as object, env.JWT_SECRET, options);
}

export function signRefreshToken(payload: TokenPayload): string {
  const options: SignOptions = { expiresIn: 60 * 60 * 24 * 30 }; // 30 días en segundos
  return jwt.sign(payload as object, env.JWT_REFRESH_SECRET, options);
}

export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as TokenPayload;
}

export function verifyRefreshToken(token: string): TokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;
}

// Mapeo userType numérico (BD) → rol string (JWT) — igual que el switch de main.php
export function mapUserTypeToRole(userType: number): UserRole {
  const map: Record<number, UserRole> = {
    1: 'super',
    2: 'manufacturer',
    3: 'distributor',
    4: 'owner',
    5: 'customer',
    6: 'consultant',
  };
  return map[userType] ?? 'consultant';
}

// Jerarquía numérica — para authorizeLevel()
export const ROLE_LEVEL: Record<UserRole, number> = {
  super:        1,
  manufacturer: 2,
  distributor:  3,
  owner:        4,
  customer:     5,
  consultant:   6,
};