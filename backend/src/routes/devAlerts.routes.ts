// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\devAlerts.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getActiveAlerts,
  getBoothAlerts,
  getAlertStats,
  resolveAlert,
} from '../controllers/devAlerts.controller';

const router = Router();

// Solo roles técnicos pueden ver alertas
router.use(authenticate);
router.use(authorize('super',  'distributor', 'consultant'));

// GET  /api/v2/dev-alerts          → alertas activas + errores recientes
router.get('/',              getActiveAlerts);

// GET  /api/v2/dev-alerts/stats    → estadísticas por periodo
router.get('/stats',         getAlertStats);

// GET  /api/v2/dev-alerts/booth/:id → historial de una máquina
router.get('/booth/:id',     getBoothAlerts);

// POST /api/v2/dev-alerts/resolve/:id → resolver alerta manualmente
router.post('/resolve/:id',  resolveAlert);

export { router as devAlertsRouter };