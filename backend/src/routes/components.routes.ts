// components.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getComponents,
  getComponentStats,
  getComponentTypes,
  getComponentBySn,
  updateComponent,
  addComponentHistory,
  createComponent, // ✅ NUEVO
} from '../controllers/components.controller';

const router = Router();

router.get('/', authenticate, authorize('super', 'manufacturer'), getComponents);
router.get('/stats',     authenticate, authorize('super', 'manufacturer'), getComponentStats);
router.get('/types',     authenticate, authorize('super', 'manufacturer'), getComponentTypes);
router.get('/:sn',       authenticate, authorize('super', 'manufacturer'), getComponentBySn);
router.post('/',         authenticate, authorize('super', 'manufacturer'), createComponent); // ✅ NUEVO
router.patch('/:sn',     authenticate, authorize('super', 'manufacturer'), updateComponent);
router.post('/:sn/history', authenticate, authorize('super', 'manufacturer'), addComponentHistory);

export { router as componentsRouter };