// src/routes/audits.routes.ts
import { Router } from 'express';
import { authenticate, authorize, authorizeLevel } from '../middleware/auth';
import {
  getAudits,
  getAuditStats,
  getBoothAudit,
  exportAudits,
} from '../controllers/audits.controller';

const router = Router();

router.use(authenticate);
// Super Admin, Consultant, Owner, Distributor, Customer pueden ver audits
router.use(authorizeLevel(6));

router.get('/',          getAudits);
router.get('/stats',     getAuditStats);
router.get('/booth/:id', getBoothAudit);
router.post('/export',   exportAudits);

export { router as auditsRouter };