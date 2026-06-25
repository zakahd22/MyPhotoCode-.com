import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  mapUserTypeToRole,
  TokenPayload,
} from '../utils/jwt';
import { AppError } from '../middleware/errorHandler';
import { logger } from '../config/logger';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 12;

// --- Helper: verifica password y migra a bcrypt si es texto plano ---
async function verifyAndMigrate(
  input: string,
  stored: string,
  onMigrate: (hash: string) => Promise<void>
): Promise<boolean> {
  const isBcrypt = stored.startsWith('$2a$') || stored.startsWith('$2b$');

  if (isBcrypt) {
    return bcrypt.compare(input, stored);
  }

  // Contrasena en texto plano (legacy) - migrar automaticamente
  if (input !== stored) return false;

  const hash = await bcrypt.hash(input, BCRYPT_ROUNDS);
  await onMigrate(hash);
  return true;
}

// --- LOGIN PANEL CLD (cld_login -> 6 roles) ---
export async function loginOwner(username: string, password: string, ip: string) {
  const loginRecord = await prisma.cld_login.findUnique({ where: { username } });

  if (!loginRecord) throw new AppError('Usuario o contrasena incorrectos', 401);

  const isValid = await verifyAndMigrate(
    password,
    loginRecord.password,
    async (hash) => {
      await prisma.cld_login.update({ where: { username }, data: { password: hash } });
    }
  );

  if (!isValid) throw new AppError('Usuario o contrasena incorrectos', 401);

  const role = mapUserTypeToRole(loginRecord.userType);

  logger.info(`Login owner '${username}' [${role}] desde IP: ${ip}`);

  let activeIncidents = 0;
  if (['super', 'manufacturer', 'distributor', 'consultant'].includes(role)) {
    const incRows = await prisma.$queryRawUnsafe<any[]>("SELECT COUNT(*) as total FROM cld_incidents WHERE status=0");
    activeIncidents = Number(incRows[0].total);
  }

  const payload: TokenPayload = {
    id: loginRecord.id_user,
    username: loginRecord.username,
    role,
  };

  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
    session: {
      id: loginRecord.id_user,
      username: loginRecord.username,
      role,
      activeIncidents: activeIncidents > 0 ? activeIncidents : undefined,
    },
  };
}

// --- LOGIN USUARIOS FINALES (appusr_user -> Panel de fotos) ---
export async function loginUser(username: string, password: string) {
  const user = await prisma.appusr_user.findUnique({ where: { username } });

  if (!user) throw new AppError('Usuario o contrasena incorrectos', 401);

  const isValid = await verifyAndMigrate(
    password,
    user.password,
    async (hash) => {
      await prisma.appusr_user.update({ where: { username }, data: { password: hash } });
    }
  );

  if (!isValid) throw new AppError('Usuario o contrasena incorrectos', 401);

  const payload: TokenPayload = {
    id: Number(user.id),
    username: user.username,
    role: 'customer',
  };

  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
    session: {
      id: Number(user.id),
      username: user.username,
      email: user.email,
      role: 'customer',
    },
  };
}

// --- REFRESH TOKEN ---
export async function refreshTokens(token: string) {
  let payload: TokenPayload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw new AppError('Refresh token invalido o expirado', 401);
  }

  const newPayload: TokenPayload = {
    id: payload.id,
    username: payload.username,
    role: payload.role,
    rentalId: payload.rentalId,
    distributorId: payload.distributorId,
  };

  return {
    accessToken: signAccessToken(newPayload),
    refreshToken: signRefreshToken(newPayload),
  };
}

// --- CAMBIO DE CONTRASENA ---
export async function changeUserPassword(
  username: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.appusr_user.findUnique({ where: { username } });
  if (!user) throw new AppError('Usuario no encontrado', 404);

  const isValid = await verifyAndMigrate(currentPassword, user.password, async () => {});
  if (!isValid) throw new AppError('Contrasena actual incorrecta', 401);

  const hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await prisma.appusr_user.update({ where: { username }, data: { password: hash } });

  return { message: 'Contrasena actualizada correctamente' };
}

