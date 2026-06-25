// manuals.routes.ts — CORREGIDO CON PERMISOS POR ROL
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getAllManuals,
  getManualById,
  createManual,
  updateManual,
  deleteManual,
  uploadManualItem,
  deleteManualItem,
  getBoothsForManual,
  assignBoothsToManual,
  removeBoothFromManual,
  downloadManualItem,
} from '../controllers/manuals.controller';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = Router();

// Configuracion de multer para subida de PDFs
const uploadDir = path.join(process.cwd(), 'uploads', 'manuals');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  },
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  if (file.mimetype === 'application/pdf' || file.mimetype.startsWith('video/')) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF or video files are allowed'));
  }
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 50 * 1024 * 1024 } }); // 50MB

// ── Endpoints públicos (descarga sin auth) ─────────────────────────────────
router.get('/download/:filename', downloadManualItem);

// ── Endpoints protegidos ────────────────────────────────────────────────────
router.use(authenticate);

// ✅ VER manuales: Super, Manufacturer, Distributor, Owner (todos pueden descargar)
router.get('/', authorize('super', 'manufacturer', 'distributor', 'owner', 'consultant'), getAllManuals);
router.get('/:id', authorize('super', 'manufacturer', 'distributor', 'owner', 'consultant'), getManualById);
router.get('/:id/booths', authorize('super', 'manufacturer', 'distributor', 'owner', 'consultant'), getBoothsForManual);

// ✅ GESTIONAR manuales: Solo Super y Manufacturer (subir, editar, borrar)
router.post('/', authorize('super', 'manufacturer'), createManual);
router.put('/:id', authorize('super', 'manufacturer'), updateManual);
router.delete('/:id', authorize('super', 'manufacturer'), deleteManual);
router.post('/:id/items', authorize('super', 'manufacturer'), upload.single('file'), uploadManualItem);
router.delete('/items/:itemId', authorize('super', 'manufacturer'), deleteManualItem);
router.post('/:id/booths', authorize('super', 'manufacturer'), assignBoothsToManual);
router.delete('/:id/booths/:boothId', authorize('super', 'manufacturer'), removeBoothFromManual);

export { router as manualsRouter };