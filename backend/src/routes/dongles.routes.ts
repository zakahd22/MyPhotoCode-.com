// src/routes/dongles.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getDongles,
  searchDongles,
  getDongleById,
  assignDongle,
  unassignDongle,
} from '../controllers/dongles.controller';

const router = Router();

router.get('/search',
  authenticate,
  authorize('super', 'manufacturer', 'owner', 'distributor', 'consultant'),
  searchDongles
);

router.get('/',               authenticate, authorize('super', 'manufacturer'), getDongles);
router.get('/:id',            authenticate, authorize('super', 'manufacturer'), getDongleById);
router.post('/:id/assign',    authenticate, authorize('super', 'manufacturer'), assignDongle);
router.delete('/:id/unassign',authenticate, authorize('super', 'manufacturer'), unassignDongle);

export { router as donglesRouter };