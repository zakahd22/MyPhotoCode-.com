// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\events.routes.ts
import { Router } from 'express';
import { authenticate, authorize, authorizeLevel } from '../middleware/auth';
import {
  getEvents,
  getEventById,
  toggleAvailable,
  trashEvent,
  getEventStats,
} from '../controllers/Events.controller';

const router = Router();

router.use(authenticate);
router.use(authorize('super', 'distributor', 'owner', 'customer', 'consultant'));

router.get('/',                    getEvents);
router.get('/:id',                 getEventById);
router.get('/:id/stats',           getEventStats);
router.patch('/:id/toggle-available', toggleAvailable);  // panic button
router.patch('/:id/trash',         trashEvent);

export default router;