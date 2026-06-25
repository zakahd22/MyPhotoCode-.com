/**
 * test-record-deletion-only.ts
 *
 * Script de prueba AISLADA: ejecuta SOLO el paso 2 (borrado de registro
 * completo a 60 días: photos + photo_files). NO ejecuta el paso 1
 * (borrado de archivo físico a 10 días).
 *
 * ⚠️ CUIDADO: en modo real este script SÍ borra filas de verdad de tu BD
 * (hasta 5000 por ejecución). Usa siempre DRY_RUN=true primero para ver
 * cuántas filas afectaría antes de correrlo en real.
 *
 * USO:
 *   # Simulación (no borra nada, solo dice cuántas borraría):
 *   $env:DRY_RUN="true"; npx ts-node --transpile-only src/scripts/test-record-deletion-only.ts
 *
 *   # Real (borra de verdad hasta 5000 filas que cumplan el plazo de 60 días):
 *   npx ts-node --transpile-only src/scripts/test-record-deletion-only.ts
 */

import 'dotenv/config';
import { deleteOldPhotoRecords } from '../services/photo-cleanup.service';
import { logger } from '../config/logger';

(async () => {
  const dryRun = process.env.DRY_RUN === 'true';
  logger.info(`=== TEST AISLADO: solo borrado de registros 60 días (DRY_RUN=${dryRun}) ===`);

  const result = await deleteOldPhotoRecords();

  logger.info(`=== TEST FINALIZADO: ${result.deleted} borrados, ${result.errors} errores ===`);
  process.exit(0);
})().catch((err) => {
  logger.error('Error ejecutando el test de borrado de registros', err);
  process.exit(1);
});