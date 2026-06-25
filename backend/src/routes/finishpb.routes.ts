// src/routes/finishpb.routes.ts
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  searchBoothForFinish,
  assignComponentToBooth,
  unassignComponentFromBooth,
  finishProduct,
} from '../controllers/finishpb.controller';

const router = Router();

// Solo super y manufacturer hacen ensamblaje de fábrica
router.use(authenticate);
router.use(authorize('super', 'manufacturer'));

router.get('/search',                          searchBoothForFinish);
router.post('/:idBooth/assign-component',       assignComponentToBooth);
router.delete('/:idBooth/component/:sn',        unassignComponentFromBooth);
router.post('/:idBooth/finish',                 finishProduct);

export { router as finishPbRouter };