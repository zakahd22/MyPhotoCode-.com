// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\emails.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  getLogs,
  getQuestions,
  getEmailStats,
} from '../controllers/emails.controller';

const router = Router();
router.use(authenticate);

// Stats
router.get('/stats',            getEmailStats);

// Templates (editor)
router.get('/templates',        getTemplates);
router.get('/templates/:id',    getTemplateById);
router.post('/templates',       authorize('super'), createTemplate);
router.put('/templates/:id',    authorize('super'), updateTemplate);
router.delete('/templates/:id', authorize('super'), deleteTemplate);

// Logs de envío (auditoría)
router.get('/logs',             getLogs);

// Preguntas / soporte
router.get('/questions',        getQuestions);

export default router;