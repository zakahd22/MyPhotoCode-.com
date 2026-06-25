// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\owners.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getOwners,
  getOwnerById,
  updateOwner,
  toggleBan,
  resetPassword,
  impersonateOwner,
  assignBooth,
  unassignBooth,
  getOwnerStats,
} from '../controllers/owners.controller';

const router = Router();

// Todas las rutas requieren autenticación
router.use(authenticate);

// ✅ FIX: rutas de LECTURA — super, manufacturer, distributor, consultant Y owner
// (owner solo verá su propia fila, filtrado dentro del controller con
//  resolveAllowedOwnerId — esta capa de rutas solo decide quién puede ENTRAR,
//  el controller decide QUÉ ve una vez dentro)
router.get('/',          authorize('super', 'distributor', 'consultant', 'owner'), getOwners);
router.get('/:id',        authorize('super',  'distributor', 'consultant', 'owner'), getOwnerById);
router.get('/:id/stats',  authorize('super', 'distributor', 'consultant', 'owner'), getOwnerStats);

// ✅ NUEVO: UPDATE — owner puede editar su propio perfil, super/distributor cualquiera
router.patch('/:id',      authorize('super', 'distributor', 'owner'), updateOwner);

// ✅ FIX: rutas ADMINISTRATIVAS — owner explícitamente excluido,
// coincide con isAdminAction() del controller (solo super/distributor)
router.patch('/:id/toggle-ban',       authorize('super', 'distributor'), toggleBan);
router.patch('/:id/reset-password',   authorize('super', 'distributor'), resetPassword);
router.post('/:id/impersonate',       authorize('super'),                impersonateOwner);
router.post('/:id/booths',            authorize('super', 'distributor'), assignBooth);
router.delete('/:id/booths/:idBooth', authorize('super', 'distributor'), unassignBooth);

export { router as ownersRouter };