import 'dotenv/config';
import { deleteOldPhotoRecords } from '../services/photo-cleanup.service';
import { logger } from '../config/logger';

(async () => {
  const dryRun = process.env.DRY_RUN === 'true';
  logger.info(`=== TEST AISLADO: solo borrado de registros 60 dias (DRY_RUN=${dryRun}) ===`);

  const result = await deleteOldPhotoRecords();

  logger.info(`=== TEST FINALIZADO: ${result.deleted} borrados, ${result.errors} errores ===`);
  process.exit(0);
})().catch((err) => {
  logger.error('Error ejecutando el test de borrado de registros', err);
  process.exit(1);
});
