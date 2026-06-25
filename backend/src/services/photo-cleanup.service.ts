/**
 * photo-cleanup.service.ts
 *
 * Lógica de negocio para el borrado automático de fotos (cumplimiento GDPR).
 *
 * Reglas:
 *  - 10 días  -> se borra el ARCHIVO FÍSICO (.jpg) del servidor, pero el
 *                registro en BD se mantiene (CLD_pDelete pasa de 1 a 0).
 *  - 15 días  -> se borra el REGISTRO de la BD por completo (photos +
 *                sus filas asociadas en photo_files).
 *
 * MAPEO REAL CONTRA schema.prisma (verificado):
 *  - Modelo `photos`:
 *      - id              BigInt (PK)
 *      - Appusr_datetime DateTime? -> fecha de la foto
 *      - CLD_pDelete     Int @default(1) -> AQUÍ asumo: 1 = archivo físico
 *                          todavía en disco, 0 = archivo ya borrado.
 *                          ⚠️ CONFIRMAR esta semántica, por si está invertida
 *                          en el resto del código que ya usa este campo.
 *  - Modelo `photo_files`:
 *      - id        Int (PK)
 *      - photoId   Int? -> referencia a photos.id (SIN @relation en el schema,
 *                  por eso no se puede usar `include`, se consulta a mano)
 *      - path      String? -> ruta del archivo en disco
 *
 * No hay relación Prisma declarada entre photos y photo_files, así que
 * se hacen dos queries (no un include) y se cruzan por photoId.
 */

import fs from 'fs/promises';
import path from 'path';
import { prisma } from '../config/database';
import { logger } from '../config/logger';
import { env } from '../config/env';

// Reutilizamos la misma carpeta que ya usa index.ts para servir /uploads
const PHOTOS_STORAGE_ROOT = env.UPLOAD_DIR;

// Modo simulación: si es true, solo se loguea lo que se haría, sin tocar
// archivos ni la BD. Útil para probar sin riesgo. Activar con DRY_RUN=true
const DRY_RUN = process.env.DRY_RUN === 'true';

const DAYS_TO_DELETE_FILE = 10;
const DAYS_TO_DELETE_RECORD = 15;

function daysAgoDate(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

/**
 * Paso 1: Borra el archivo físico de fotos con más de 10 días
 * cuyo CLD_pDelete todavía indique que el archivo existe (1).
 */
export async function deleteOldPhotoFiles(): Promise<{ processed: number; errors: number }> {
  const cutoff = daysAgoDate(DAYS_TO_DELETE_FILE);
  let processed = 0;
  let errors = 0;

  const photosToClean = await prisma.photos.findMany({
    where: {
      Appusr_datetime: { lt: cutoff },
      CLD_pDelete: 1,
    },
    select: { id: true },
    take: 1000, // batch, por si hay millones de filas
  });

  logger.info(`[photo-cleanup] ${photosToClean.length} fotos candidatas a borrado de archivo (>${DAYS_TO_DELETE_FILE} días)`);

  if (photosToClean.length === 0) {
    return { processed, errors };
  }

  const photoIds = photosToClean.map((p) => p.id);

  // photo_files no tiene relación Prisma declarada -> se consulta aparte
  const files = await prisma.photo_files.findMany({
    where: { photoId: { in: photoIds.map((id) => Number(id)) } },
  });

  const filesByPhotoId = new Map<number, typeof files>();
  for (const f of files) {
    if (f.photoId === null) continue;
    const list = filesByPhotoId.get(f.photoId) ?? [];
    list.push(f);
    filesByPhotoId.set(f.photoId, list);
  }

  for (const id of photoIds) {
    const numericId = Number(id);
    try {
      const photoFiles = filesByPhotoId.get(numericId) ?? [];

      for (const file of photoFiles) {
        if (!file.path) continue;
        const fullPath = path.isAbsolute(file.path)
          ? file.path
          : path.join(PHOTOS_STORAGE_ROOT, file.path);

        if (DRY_RUN) {
          logger.info(`[photo-cleanup][DRY_RUN] Borraría archivo: ${fullPath}`);
        } else {
          try {
            await fs.unlink(fullPath);
          } catch (err: any) {
            // Si el archivo ya no existe, no es un error real, lo ignoramos.
            if (err.code !== 'ENOENT') throw err;
          }
        }
      }

      if (DRY_RUN) {
        logger.info(`[photo-cleanup][DRY_RUN] Marcaría CLD_pDelete=0 en photo id=${numericId}`);
      } else {
        await prisma.photos.update({
          where: { id },
          data: { CLD_pDelete: 0 },
        });
      }

      processed++;
    } catch (err) {
      errors++;
      logger.error(`[photo-cleanup] Error borrando archivo de photo id=${numericId}`, err);
    }
  }

  logger.info(`[photo-cleanup] Borrado de archivos completado: ${processed} ok, ${errors} errores`);
  return { processed, errors };
}

/**
 * Paso 2: Borra el registro completo de BD (photos + photo_files)
 * para fotos con más de 60 días.
 */
export async function deleteOldPhotoRecords(): Promise<{ deleted: number; errors: number }> {
  const cutoff = daysAgoDate(DAYS_TO_DELETE_RECORD);
  let deleted = 0;
  let errors = 0;

  const photosToDelete = await prisma.photos.findMany({
    where: { Appusr_datetime: { lt: cutoff } },
    select: { id: true },
    take: 5000, // batch para no bloquear la tabla con millones de filas
  });

  logger.info(`[photo-cleanup] ${photosToDelete.length} fotos candidatas a borrado de registro (>${DAYS_TO_DELETE_RECORD} días)`);

  if (photosToDelete.length === 0) {
    return { deleted: 0, errors: 0 };
  }

  const ids = photosToDelete.map((p) => p.id);
  const numericIds = ids.map((id) => Number(id));

  if (DRY_RUN) {
    logger.info(`[photo-cleanup][DRY_RUN] Borraría ${ids.length} registros de photos + sus photo_files. IDs ejemplo: ${ids.slice(0, 5).join(', ')}...`);
    return { deleted: ids.length, errors: 0 };
  }

  try {
    await prisma.$transaction([
      prisma.photo_files.deleteMany({ where: { photoId: { in: numericIds } } }),
      prisma.photos.deleteMany({ where: { id: { in: ids } } }),
    ]);
    deleted = ids.length;
  } catch (err) {
    errors = ids.length;
    logger.error('[photo-cleanup] Error en transacción de borrado de registros', err);
  }

  logger.info(`[photo-cleanup] Borrado de registros completado: ${deleted} ok, ${errors} errores`);
  return { deleted, errors };
}

/**
 * Función orquestadora: ejecuta ambos pasos en orden.
 */
export async function runPhotoCleanup(): Promise<void> {
  logger.info('[photo-cleanup] === Iniciando ciclo de limpieza de fotos ===');
  await deleteOldPhotoFiles();
  await deleteOldPhotoRecords();
  logger.info('[photo-cleanup] === Ciclo de limpieza finalizado ===');
}