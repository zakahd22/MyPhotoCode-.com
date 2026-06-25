// src/routes/fcode.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getFcodeList,
  getDongleHistory,
  generateCode,
  resetDongle,
  disableCode,
  getFcodeStats,
} from '../controllers/fcode.controller';

const router = Router();

// Solo Super Admin puede gestionar F-Codes
router.use(authenticate);
router.use(authorize('super'));

router.get('/',          getFcodeList);
router.get('/stats',     getFcodeStats);
router.get('/dongle/:id', getDongleHistory);
router.post('/generate', generateCode);
router.post('/reset',    resetDongle);
router.post('/disable',  disableCode);

export { router as fcodeRouter };