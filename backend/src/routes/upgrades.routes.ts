// upgrades.routes.ts — CORREGIDO CON PERMISOS POR ROL
import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getUpgrades,
  getVersions,
  createVersion,
  createRule,
  deleteRule,
  updateRule,
  checkUpgrade,
  downloadUpgrade,
  confirmUpgrade,
  getUpgradeStats,
} from '../controllers/upgrades.controller';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = Router();

// Configuración de multer para archivos .exe
const uploadDir = path.join(process.cwd(), 'uploads', 'upgrades');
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
    cb(null, 'upgrade-' + uniqueSuffix + ext);
  },
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowed = ['.exe', '.zip', '.msi', '.dll', '.tar', '.gz'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only .exe, .zip, .msi, .dll files are allowed'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB máximo
});

// ── Endpoints públicos (usados por las cabinas) ────────────────────────────
router.get('/check',     checkUpgrade);     // ?idBooth=X&idDongle=Y&UPGRADEid=Z
router.get('/download/:idBootDC', downloadUpgrade);
router.post('/confirm',  confirmUpgrade);

// ── Endpoints protegidos (panel admin) ─────────────────────────────────────
router.use(authenticate);

// ✅ VER upgrades: Super y Manufacturer
router.get('/', authorize('super', 'manufacturer'), getUpgrades);
router.get('/stats', authorize('super', 'manufacturer'), getUpgradeStats);
router.get('/versions', authorize('super', 'manufacturer'), getVersions);

// ✅ GESTIONAR upgrades: Solo Super y Manufacturer (subir parches, crear reglas)
router.post('/versions', authorize('super', 'manufacturer'), upload.single('file'), createVersion);
router.post('/rules', authorize('super', 'manufacturer'), createRule);
router.put('/rules/:id', authorize('super', 'manufacturer'), updateRule);
router.delete('/rules/:id', authorize('super', 'manufacturer'), deleteRule);

export { router as upgradesRouter };