// src/routes/production.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getProductions,
  getProductionById,
  getBoothTypes,
  createProduction,
  updateProduction,
} from '../controllers/production.controller';

const router = Router();

// Todas las rutas requieren autenticación
router.use(authenticate);
// Solo super y manufacturer tienen acceso a Production Orders
router.use(authorize('super', 'manufacturer'));

// GET  /api/v2/productions/booth-types  → tipos de cabina disponibles (para el formulario)
// ⚠️  Esta ruta DEBE ir ANTES de /:id para que Express no la confunda con un id
router.get('/booth-types', getBoothTypes);

// GET  /api/v2/productions        → lista de órdenes
// POST /api/v2/productions        → crear orden (genera máquinas)
router.get('/',    getProductions);
router.post('/',   createProduction);

// GET   /api/v2/productions/:id   → detalle de una orden con sus máquinas
// PATCH /api/v2/productions/:id   → cerrar/cancelar orden
router.get('/:id',   getProductionById);
router.patch('/:id', updateProduction);

export { router as productionRouter };