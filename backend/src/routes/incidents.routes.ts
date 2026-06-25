// incidents.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getIncidents,
  getIncidentById,
  updateIncident,
  addComment,
} from '../controllers/incidents.controller';

const router = Router();

// ✅ Todos pueden VER (con filtro multitenant en controller)
router.get('/',                authenticate, authorize('super', 'manufacturer', 'distributor', 'owner', 'consultant'), getIncidents);
router.get('/:id',             authenticate, authorize('super', 'manufacturer', 'distributor', 'owner', 'consultant'), getIncidentById);

// ✅ Super, Manufacturer, Distributor pueden actualizar (Nivel 1 y 2)
router.patch('/:id',           authenticate, authorize('super', 'manufacturer', 'distributor'), updateIncident);

// ✅ Todos pueden comentar
router.post('/:id/comments',   authenticate, authorize('super', 'manufacturer', 'distributor', 'owner', 'consultant'), addComment);

export { router as incidentsRouter };