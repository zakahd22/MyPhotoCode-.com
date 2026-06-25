// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\photos.routes.ts
import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import {
  getPhotos,
  searchByCode,
  getPhotoById,
  deletePhoto,
  restorePhoto,
  getPhotoStats,
} from '../controllers/photos.controller';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Stats (before /:id to avoid conflict)
router.get('/stats',        getPhotoStats);

// Search by PhotoCode
router.get('/search',       searchByCode);

// List with filters
router.get('/',             getPhotos);

// Detail
router.get('/:id',          getPhotoById);

// Soft delete (GDPR)
router.delete('/:id',       deletePhoto);

// Restore
router.patch('/:id/restore', restorePhoto);

export default router;
