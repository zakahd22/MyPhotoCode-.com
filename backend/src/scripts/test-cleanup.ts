/**
 * test-cleanup.ts
 *
 * Script de prueba manual. Ejecuta UNA vez la limpieza de fotos
 * y termina (no es un proceso que se queda corriendo, a diferencia
 * del cron en cleanup-cron.ts).
 *
 * USO:
 *   # Modo simulación (recomendado la primera vez, no borra nada de verdad):
 *   set DRY_RUN=true && npx ts-node src/scripts/test-cleanup.ts        (CMD)
 *   $env:DRY_RUN="true"; npx ts-node src/scripts/test-cleanup.ts       (PowerShell)
 *
 *   # Modo real (borra de verdad archivos/registros que cumplan los plazos):
 *   npx ts-node src/scripts/test-cleanup.ts
 */

import 'dotenv/config';
import { runPhotoCleanup } from '../services/photo-cleanup.service';
import { logger } from '../config/logger';

(async () => {
  const dryRun = process.env.DRY_RUN === 'true';
  logger.info(`=== TEST MANUAL DE LIMPIEZA DE FOTOS (DRY_RUN=${dryRun}) ===`);

  await runPhotoCleanup();

  logger.info('=== TEST FINALIZADO ===');
  process.exit(0);
})().catch((err) => {
  logger.error('Error ejecutando el test de limpieza', err);
  process.exit(1);
});