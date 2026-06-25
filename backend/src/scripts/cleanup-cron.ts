/**
 * cleanup-cron.ts
 *
 * Registra el cron job que ejecuta la limpieza automática de fotos.
 * Se importa una vez desde el arranque del servidor (server.ts / app.ts)
 * para que el proceso quede vivo programando la tarea.
 *
 * Instalación previa:
 *   npm install node-cron
 *   npm install -D @types/node-cron
 */

import cron from 'node-cron';
import { runPhotoCleanup } from '../services/photo-cleanup.service';
import { logger } from '../config/logger';
import { env } from '../config/env';

// Por defecto: todos los días a las 03:00 (hora baja de tráfico).
// Formato cron: minuto hora día mes día-semana
// Añade PHOTO_CLEANUP_CRON a env.ts si quieres poder cambiarlo por .env;
// si no lo añades, simplemente se usa el valor por defecto de abajo.
const CRON_SCHEDULE = (env as any).PHOTO_CLEANUP_CRON || '0 3 * * *';

let isRunning = false;

export function startPhotoCleanupCron(): void {
  cron.schedule(CRON_SCHEDULE, async () => {
    if (isRunning) {
      logger.warn('[photo-cleanup-cron] Ejecución anterior aún en curso, se omite este ciclo');
      return;
    }

    isRunning = true;
    try {
      await runPhotoCleanup();
    } catch (err) {
      logger.error('[photo-cleanup-cron] Error inesperado durante la limpieza', err);
    } finally {
      isRunning = false;
    }
  });

  logger.info(`[photo-cleanup-cron] Cron registrado con horario "${CRON_SCHEDULE}"`);
}